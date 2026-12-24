import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseSender(rawFrom: string): { name: string; email: string } {
  const m = rawFrom.trim().match(/^(.+?)\s*<([^>]+)>$/);
  if (m) return { name: m[1].trim().replace(/^["']|["']$/g, ''), email: m[2].trim() };
  return { name: 'AD Emas Cursos', email: rawFrom.trim() };
}

function buildHtml(studentName: string, courseTitle: string, instructorName: string | null, courseUrl: string, appUrl: string): string {
  const firstName = escapeHtml(studentName.trim().split(/\s+/)[0] || 'Aluno(a)');
  const safeCourse = escapeHtml(courseTitle);
  const safeInstructor = instructorName
    ? `<p style="margin:0 0 18px;font-size:14px;color:#94a3b8;">Instrutor: <strong style="color:#e2e8f0;">${escapeHtml(instructorName)}</strong></p>`
    : '';
  const safeCourseUrl = escapeHtml(courseUrl);
  const safeAppUrl = escapeHtml(appUrl);

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background-color:#07142b;font-family:Arial,Helvetica,sans-serif;color:#e2e8f0;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#07142b;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#0b1d3a;border:1px solid rgba(56,189,248,0.25);border-radius:16px;overflow:hidden;">
        <tr><td style="padding:28px 28px 20px;border-bottom:1px solid rgba(255,255,255,0.08);">
          <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#38bdf8;">Assembleia de Deus - Emas - PB</p>
          <h1 style="margin:0;font-size:22px;color:#ffffff;">Sua inscricao foi aprovada!</h1>
        </td></tr>
        <tr><td style="padding:28px;">
          <p style="margin:0 0 16px;font-size:16px;color:#f8fafc;">Ola, <strong>${firstName}</strong>!</p>
          <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#cbd5e1;">
            Sua solicitacao de inscricao no curso <strong style="color:#ffffff;">${safeCourse}</strong> foi <strong style="color:#34d399;">aprovada</strong> pela administracao.
          </p>
          ${safeInstructor}
          <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#cbd5e1;">
            Voce ja pode acessar a Area do Aluno para acompanhar os modulos e assistir as aulas liberadas.
          </p>
          <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 24px;">
            <tr><td align="center" style="border-radius:10px;background-color:#00B8FF;">
              <a href="${safeCourseUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 24px;font-size:15px;font-weight:700;color:#061224;text-decoration:none;">
                Acessar o curso agora
              </a>
            </td></tr>
          </table>
          <p style="margin:0;font-size:12px;color:#94a3b8;">Link direto: <a href="${safeCourseUrl}" style="color:#38bdf8;word-break:break-all;">${safeCourseUrl}</a></p>
          <p style="margin:8px 0 0;font-size:12px;color:#94a3b8;">Area do Aluno: <a href="${safeAppUrl}" style="color:#38bdf8;word-break:break-all;">${safeAppUrl}</a></p>
        </td></tr>
        <tr><td style="padding:18px 28px;border-top:1px solid rgba(255,255,255,0.08);background-color:#07142b;text-align:center;">
          <p style="margin:0 0 4px;font-size:12px;color:#94a3b8;">Templo Central da Assembleia de Deus - Emas - PB</p>
          <p style="margin:0;font-size:12px;font-style:italic;color:#64748b;">"Tudo o que fizerem, facam de todo o coracao, como para o Senhor." - Colossenses 3:23</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ sent: false, error: 'Metodo nao permitido.' }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const apiKey = Deno.env.get('SUPABASE_ANON_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    const brevoApiKey = (Deno.env.get('BREVO_API_KEY') ?? '').trim();
    const resendApiKey = (Deno.env.get('RESEND_API_KEY') ?? '').trim();
    const fromEmail = (Deno.env.get('FROM_EMAIL') ?? '').trim();
    const rawAppUrl = (Deno.env.get('APP_URL') || 'https://socialademas.github.io/AD-Emas').replace(/\/+$/, '');

    if (!supabaseUrl || !apiKey) {
      return jsonResponse({ sent: false, error: 'Configuracao interna do Supabase incompleta.' }, 500);
    }

    const authHeader = req.headers.get('Authorization') ?? '';
    const jwt = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!jwt) {
      return jsonResponse({ sent: false, error: 'Token de autenticacao ausente.' }, 401);
    }

    const db = createClient(supabaseUrl, apiKey, {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: authData, error: authErr } = await db.auth.getUser(jwt);
    if (authErr || !authData.user) {
      return jsonResponse({ sent: false, error: 'Sessao invalida ou expirada.' }, 401);
    }

    const { data: caller, error: callerErr } = await db
      .from('profiles')
      .select('role, is_active')
      .eq('id', authData.user.id)
      .maybeSingle();

    if (callerErr) {
      return jsonResponse({ sent: false, error: `Erro ao validar admin: ${callerErr.message}` }, 403);
    }
    if (!caller || caller.role !== 'admin' || caller.is_active === false) {
      return jsonResponse({ sent: false, error: 'Acesso restrito a administradores.' }, 403);
    }

    const body = (await req.json().catch(() => ({}))) as { enrollmentId?: string };
    const enrollmentId = body.enrollmentId?.trim();
    if (!enrollmentId) {
      return jsonResponse({ sent: false, error: 'enrollmentId obrigatorio.' }, 400);
    }

    const { data: enrollment, error: enrErr } = await db
      .from('enrollments')
      .select('id, user_id, course_id, status')
      .eq('id', enrollmentId)
      .maybeSingle();

    if (enrErr || !enrollment) {
      return jsonResponse({ sent: false, error: 'Solicitacao nao encontrada.' }, 404);
    }
    if (enrollment.status !== 'approved') {
      return jsonResponse({ sent: false, error: 'Solicitacao ainda nao esta aprovada.' }, 400);
    }

    const [studentRes, courseRes] = await Promise.all([
      db.from('profiles').select('full_name, email').eq('id', enrollment.user_id).maybeSingle(),
      db.from('courses').select('title, instructor_name').eq('id', enrollment.course_id).maybeSingle(),
    ]);

    const student = studentRes.data;
    const course = courseRes.data;
    if (!student?.email) {
      return jsonResponse({ sent: false, error: 'Aluno sem e-mail cadastrado.' }, 200);
    }
    if (!course) {
      return jsonResponse({ sent: false, error: 'Curso nao encontrado.' }, 404);
    }

    const appAreaUrl = `${rawAppUrl}/app`;
    const courseUrl = `${rawAppUrl}/app/curso/${enrollment.course_id}`;
    const subject = `Inscricao aprovada: ${course.title} - AD Emas`;
    const html = buildHtml(student.full_name || 'Aluno(a)', course.title, course.instructor_name ?? null, courseUrl, appAreaUrl);

    if (brevoApiKey) {
      if (!fromEmail) {
        return jsonResponse({ sent: false, error: 'Configure FROM_EMAIL com o Gmail verificado no Brevo.' }, 200);
      }
      const sender = parseSender(fromEmail);
      const brevoRes = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': brevoApiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender,
          to: [{ email: student.email, name: student.full_name || 'Aluno(a)' }],
          subject,
          htmlContent: html,
        }),
      });
      const brevoJson = (await brevoRes.json().catch(() => ({}))) as { messageId?: string; message?: string };
      if (!brevoRes.ok) {
        return jsonResponse({ sent: false, error: brevoJson.message || `Erro Brevo HTTP ${brevoRes.status}` }, 200);
      }
      return jsonResponse({ sent: true, emailId: brevoJson.messageId ?? null, recipient: student.email });
    }

    if (resendApiKey) {
      const resendRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail || 'AD Emas Cursos <onboarding@resend.dev>',
          to: [student.email],
          subject,
          html,
        }),
      });
      const resendJson = (await resendRes.json().catch(() => ({}))) as { id?: string; message?: string };
      if (!resendRes.ok) {
        return jsonResponse({ sent: false, error: resendJson.message || `Erro Resend HTTP ${resendRes.status}` }, 200);
      }
      return jsonResponse({ sent: true, emailId: resendJson.id ?? null, recipient: student.email });
    }

    return jsonResponse({ sent: false, error: 'Configure BREVO_API_KEY (ou RESEND_API_KEY) nos Secrets do Supabase.' }, 200);
  } catch (err) {
    return jsonResponse({ sent: false, error: err instanceof Error ? err.message : 'Erro interno.' }, 200);
  }
});
