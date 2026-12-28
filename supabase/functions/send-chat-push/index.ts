// Supabase Edge Function: send-chat-push
// Envia Web Push real (PWA em segundo plano/fechado) quando chega nova mensagem no chat de dúvidas.
// Secrets necessários no Supabase (opcional — se não configurados, retorna ok:false sem quebrar o chat):
//   VAPID_PUBLIC_KEY
//   VAPID_PRIVATE_KEY
//   VAPID_SUBJECT (ex.: mailto:socialademas@gmail.com)
//   APP_URL       (ex.: https://socialademas.github.io/AD-Emas)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json(405, { ok: false, error: 'Method not allowed' });

  const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY')?.trim();
  const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY')?.trim();
  const vapidSubject = Deno.env.get('VAPID_SUBJECT')?.trim() || 'mailto:socialademas@gmail.com';
  const appUrl = (Deno.env.get('APP_URL')?.trim() || 'https://socialademas.github.io/AD-Emas').replace(/\/$/, '');

  if (!vapidPublic || !vapidPrivate) {
    return json(200, { ok: false, skipped: true, reason: 'VAPID secrets não configurados.' });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseAnon = Deno.env.get('SUPABASE_ANON_KEY')!;
  const supabaseService = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  const authHeader = req.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    return json(401, { ok: false, error: 'Token de autenticação ausente.' });
  }

  // Valida usuário autenticado
  const userClient = createClient(supabaseUrl, supabaseAnon, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: authErr } = await userClient.auth.getUser();
  if (authErr || !userData.user) {
    return json(401, { ok: false, error: 'Sessão inválida.' });
  }

  const body = await req.json().catch(() => ({}));
  const messageId = typeof body?.message_id === 'string' ? body.message_id : '';
  if (!messageId) return json(400, { ok: false, error: 'message_id obrigatório.' });

  const adminDb = createClient(supabaseUrl, supabaseService);

  const { data: msg, error: msgErr } = await adminDb
    .from('course_messages')
    .select('id, student_id, course_id, sender_id, sender_role, message')
    .eq('id', messageId)
    .maybeSingle();

  if (msgErr || !msg) {
    return json(404, { ok: false, error: 'Mensagem não encontrada.' });
  }

  // Garante que apenas o próprio remetente dispare o push desta mensagem
  if (msg.sender_id !== userData.user.id) {
    return json(403, { ok: false, error: 'Sem permissão para disparar push desta mensagem.' });
  }

  const { data: courseRow } = await adminDb
    .from('courses')
    .select('title')
    .eq('id', msg.course_id)
    .maybeSingle();

  const { data: studentRow } = await adminDb
    .from('profiles')
    .select('full_name')
    .eq('id', msg.student_id)
    .maybeSingle();

  const courseTitle = courseRow?.title || 'Curso AD Emas';
  const studentName = studentRow?.full_name || 'Aluno';

  // Determina destinatários:
  // - Se quem enviou foi o instrutor -> notifica apenas o aluno dono da conversa
  // - Se quem enviou foi o aluno -> notifica admins/super_admins ativos
  let recipientIds: string[] = [];
  let title = 'AD Emas Cursos';
  let targetUrl = `${appUrl}/app/curso/${msg.course_id}#duvidas`;

  if (msg.sender_role === 'instructor') {
    recipientIds = [msg.student_id];
    title = `Nova resposta — ${courseTitle}`;
  } else {
    const { data: admins } = await adminDb
      .from('profiles')
      .select('id')
      .in('role', ['admin', 'super_admin'])
      .eq('is_active', true);
    recipientIds = (admins ?? []).map((a: { id: string }) => a.id).filter((id: string) => id !== msg.sender_id);
    title = `Nova dúvida de ${studentName}`;
    targetUrl = `${appUrl}/admin/duvidas`;
  }

  if (recipientIds.length === 0) {
    return json(200, { ok: true, sent: 0 });
  }

  const { data: subs } = await adminDb
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .in('user_id', recipientIds);

  if (!subs || subs.length === 0) {
    return json(200, { ok: true, sent: 0 });
  }

  webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);

  const payload = JSON.stringify({
    title,
    body: String(msg.message).slice(0, 140),
    url: targetUrl,
    tag: `ad-emas-chat-${msg.course_id}`,
  });

  let sent = 0;
  const staleIds: string[] = [];
  const errors: string[] = [];

  for (const s of subs as { id: string; endpoint: string; p256dh: string; auth: string }[]) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        payload,
        { TTL: 3600, urgency: 'high' },
      );
      sent++;
    } catch (err) {
      const e = err as { statusCode?: number; body?: string; message?: string };
      console.error('[send-chat-push] Erro ao enviar push:', e.statusCode, e.body || e.message);
      errors.push(`${e.statusCode ?? 'ERR'}: ${e.body || e.message || 'falha desconhecida'}`);
      if (e.statusCode === 404 || e.statusCode === 410) {
        staleIds.push(s.id);
      }
    }
  }

  if (staleIds.length > 0) {
    await adminDb.from('push_subscriptions').delete().in('id', staleIds);
  }

  return json(200, {
    ok: sent > 0 || errors.length === 0,
    sent,
    subscriptions: subs.length,
    errors: errors.length > 0 ? errors : undefined,
  });
});
