/**
 * Supabase Edge Function: send-enrollment-email
 * Plataforma de Cursos — Assembleia de Deus — Emas - PB
 *
 * Abordagem escolhida: chamada autenticada pelo painel /admin via `supabase.functions.invoke('send-enrollment-email')`
 * logo após a aprovação da solicitação no banco de dados.
 * Por quê? É mais simples de operar neste projeto (dispensa configuração manual de Database Webhook e URLs de
 * callback extras), valida o JWT + papel `admin` no servidor usando `SUPABASE_SERVICE_ROLE_KEY`, e retorna
 * o status real do envio para a UI do administrador exibir feedback imediato sem nunca quebrar a aprovação no banco.
 *
 * Variáveis de ambiente (Secrets) necessárias no Supabase:
 *   - RESEND_API_KEY : Chave de API do Resend (ex.: re_xxxxxxxxx)
 *   - FROM_EMAIL     : Remetente verificado no Resend (ex.: "AD Emas Cursos <cursos@seudominio.com.br>")
 *   - APP_URL        : URL pública da plataforma (ex.: "https://socialademas.github.io/AD-Emas")
 *   (SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY são injetadas automaticamente pelo Supabase Edge Runtime)
 *
 * Deploy via Supabase CLI:
 *   supabase secrets set RESEND_API_KEY="re_..." FROM_EMAIL="AD Emas <cursos@seudominio.com>" APP_URL="https://socialademas.github.io/AD-Emas"
 *   supabase functions deploy send-enrollment-email
 */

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

function buildApprovalEmailHtml(params: {
  studentName: string;
  courseTitle: string;
  instructorName: string | null;
  courseUrl: string;
  appUrl: string;
}): string {
  const firstName = escapeHtml(params.studentName.trim().split(/\s+/)[0] || 'Aluno(a)');
  const courseTitle = escapeHtml(params.courseTitle);
  const instructorLine = params.instructorName
    ? `<p style="margin:0 0 18px;font-size:14px;color:#94a3b8;">Instrutor: <strong style="color:#e2e8f0;">${escapeHtml(params.instructorName)}</strong></p>`
    : '';
  const courseUrl = escapeHtml(params.courseUrl);
  const appUrl = escapeHtml(params.appUrl);

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Inscrição aprovada — ${courseTitle}</title>
</head>
<body style="margin:0;padding:0;background-color:#07142b;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#e2e8f0;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#07142b;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#0b1d3a;border:1px solid rgba(56,189,248,0.22);border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:28px 28px 20px;border-bottom:1px solid rgba(255,255,255,0.08);background:linear-gradient(135deg,#0b1d3a 0%,#0f2952 100%);">
              <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#38bdf8;">
                Assembleia de Deus — Emas - PB
              </p>
              <h1 style="margin:0;font-size:22px;line-height:1.3;color:#ffffff;">
                Sua inscrição foi aprovada!
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#f8fafc;">
                Olá, <strong>${firstName}</strong>!
              </p>
              <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#cbd5e1;">
                Temos uma ótima notícia: sua solicitação de inscrição no curso <strong style="color:#ffffff;">${courseTitle}</strong> foi <strong style="color:#34d399;">aprovada</strong> pela administração.
              </p>
              ${instructorLine}
              <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#cbd5e1;">
                Você já pode entrar na Área do Aluno para acompanhar os módulos, assistir às aulas liberadas e registrar sua evolução.
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 24px;">
                <tr>
                  <td align="center" style="border-radius:10px;background-color:#0ea5e9;">
                    <a href="${courseUrl}" target="_blank" rel="noopener noreferrer"
                       style="display:inline-block;padding:13px 24px;font-size:15px;font-weight:700;color:#061224;text-decoration:none;">
                      Acessar o curso agora
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:0;font-size:13px;line-height:1.5;color:#94a3b8;">
                Se o botão não abrir, copie e cole este link no seu navegador:<br />
                <a href="${courseUrl}" style="color:#38bdf8;word-break:break-all;">${courseUrl}</a>
              </p>
              <p style="margin:12px 0 0;font-size:12px;color:#94a3b8;">
                Área do Aluno: <a href="${appUrl}" style="color:#38bdf8;word-break:break-all;">${appUrl}</a>
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 28px;border-top:1px solid rgba(255,255,255,0.08);background-color:#07142b;text-align:center;">
              <p style="margin:0 0 6px;font-size:12px;color:#94a3b8;">
                Templo Central da Assembleia de Deus — Emas - PB
              </p>
              <p style="margin:0;font-size:12px;font-style:italic;color:#64748b;">
                "Tudo o que fizerem, façam de todo o coração, como para o Senhor." — Colossenses 3:23
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ sent: false, error: 'Método não permitido.' }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const resendApiKey = Deno.env.get('RESEND_API_KEY');
    const fromEmail = Deno.env.get('FROM_EMAIL') || 'AD Emas Cursos <onboarding@resend.dev>';
    const rawAppUrl = (Deno.env.get('APP_URL') || 'https://socialademas.github.io/AD-Emas').replace(/\/+$/, '');

    const apiKey = supabaseAnonKey || serviceRoleKey;
    if (!supabaseUrl || !apiKey) {
      console.error('[send-enrollment-email] SUPABASE_URL ou chave do Supabase ausente.');
      return jsonResponse({ sent: false, error: 'Configuração interna do Supabase incompleta.' }, 500);
    }

    // 1. Valida autenticação do chamador via Bearer JWT
    const authHeader = req.headers.get('Authorization') ?? '';
    const jwt = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!jwt) {
      return jsonResponse({ sent: false, error: 'Token de autenticação ausente.' }, 401);
    }

    // Usa o próprio JWT autenticado do administrador (respeita RLS + policies de admin
    // sem depender de grants extras para service_role em projetos criados via SQL Editor)
    const dbClient = createClient(supabaseUrl, apiKey, {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: authData, error: authErr } = await dbClient.auth.getUser(jwt);
    if (authErr || !authData.user) {
      return jsonResponse({ sent: false, error: `Sessão inválida ou expirada (${authErr?.message ?? 'no user'}).` }, 401);
    }

    // 2. Verifica se o chamador é um administrador ativo
    const { data: callerProfile, error: callerErr } = await dbClient
      .from('profiles')
      .select('role, is_active')
      .eq('id', authData.user.id)
      .maybeSingle();

    if (callerErr) {
      console.error('[send-enrollment-email] Erro ao consultar profile do admin:', callerErr);
      return jsonResponse({ sent: false, error: `Erro ao validar perfil admin: ${callerErr.message}` }, 403);
    }
    if (!callerProfile || callerProfile.role !== 'admin' || callerProfile.is_active === false) {
      return jsonResponse({ sent: false, error: 'Acesso restrito a administradores.' }, 403);
    }

    // 3. Lê o payload { enrollmentId }
    const payload = (await req.json().catch(() => ({}))) as { enrollmentId?: string };
    const enrollmentId = payload.enrollmentId?.trim();
    if (!enrollmentId) {
      return jsonResponse({ sent: false, error: 'enrollmentId é obrigatório.' }, 400);
    }

    // 4. Busca a solicitação aprovada, o perfil do aluno e o curso
    const { data: enrollment, error: enrErr } = await dbClient
      .from('enrollments')
      .select('id, user_id, course_id, status')
      .eq('id', enrollmentId)
      .maybeSingle();

    if (enrErr || !enrollment) {
      return jsonResponse({ sent: false, error: 'Solicitação de inscrição não encontrada.' }, 404);
    }
    if (enrollment.status !== 'approved') {
      return jsonResponse({ sent: false, error: 'A solicitação ainda não está com status aprovado.' }, 400);
    }

    const [studentRes, courseRes] = await Promise.all([
      dbClient.from('profiles').select('full_name, email').eq('id', enrollment.user_id).maybeSingle(),
      dbClient.from('courses').select('title, instructor_name').eq('id', enrollment.course_id).maybeSingle(),
    ]);

    const student = studentRes.data;
    const course = courseRes.data;
    if (!student?.email) {
      console.error('[send-enrollment-email] Aluno sem e-mail cadastrado:', enrollment.user_id);
      return jsonResponse({ sent: false, error: 'O aluno não possui e-mail cadastrado.' }, 200);
    }
    if (!course) {
      return jsonResponse({ sent: false, error: 'Curso não encontrado.' }, 404);
    }

    if (!resendApiKey) {
      console.error('[send-enrollment-email] RESEND_API_KEY não configurada nos Secrets da Edge Function.');
      return jsonResponse(
        {
          sent: false,
          error: 'RESEND_API_KEY não configurada nos Secrets do Supabase.',
        },
        200,
      );
    }

    const appAreaUrl = `${rawAppUrl}/app`;
    const courseUrl = `${rawAppUrl}/app/curso/${enrollment.course_id}`;
    const html = buildApprovalEmailHtml({
      studentName: student.full_name || 'Aluno(a)',
      courseTitle: course.title,
      instructorName: course.instructor_name ?? null,
      courseUrl,
      appUrl: appAreaUrl,
    });

    // 5. Dispara o e-mail via Resend API
    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [student.email],
        subject: `Inscrição aprovada: ${course.title} — AD Emas`,
        html,
      }),
    });

    const resendJson = (await resendRes.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!resendRes.ok) {
      console.error('[send-enrollment-email] Erro Resend:', resendRes.status, resendJson);
      return jsonResponse(
        {
          sent: false,
          error: resendJson.message || `Falha no provedor de e-mail (HTTP ${resendRes.status}).`,
        },
        200,
      );
    }

    return jsonResponse({
      sent: true,
      emailId: resendJson.id ?? null,
      recipient: student.email,
    });
  } catch (err) {
    console.error('[send-enrollment-email] Erro inesperado:', err);
    return jsonResponse(
      {
        sent: false,
        error: err instanceof Error ? err.message : 'Erro interno ao enviar e-mail.',
      },
      200,
    );
  }
});
