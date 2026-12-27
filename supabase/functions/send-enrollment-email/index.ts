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
    const serviceId = (Deno.env.get('EMAILJS_SERVICE_ID') ?? '').trim();
    const templateId = (Deno.env.get('EMAILJS_TEMPLATE_ID') ?? '').trim();
    const publicKey = (Deno.env.get('EMAILJS_PUBLIC_KEY') ?? '').trim();
    const privateKey = (Deno.env.get('EMAILJS_PRIVATE_KEY') ?? '').trim();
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

    if (callerErr || !caller || !['admin', 'super_admin'].includes(caller.role) || caller.is_active === false) {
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
    if (!serviceId || !templateId || !publicKey) {
      return jsonResponse(
        { sent: false, error: 'Configure EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID e EMAILJS_PUBLIC_KEY nos Secrets.' },
        200,
      );
    }

    const studentName = student.full_name || 'Aluno(a)';
    const firstName = studentName.trim().split(/\s+/)[0] || 'Aluno(a)';
    const payload: Record<string, unknown> = {
      service_id: serviceId,
      template_id: templateId,
      user_id: publicKey,
      template_params: {
        to_email: student.email,
        to_name: studentName,
        first_name: firstName,
        course_title: course.title,
        instructor_name: course.instructor_name || 'Edinaldo Rodrigues',
        course_url: `${rawAppUrl}/app/curso/${enrollment.course_id}`,
        app_url: `${rawAppUrl}/app`,
        subject: `Inscricao aprovada: ${course.title} - AD Emas`,
      },
    };
    if (privateKey) payload.accessToken = privateKey;

    const res = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const text = await res.text().catch(() => '');
    if (!res.ok) {
      return jsonResponse({ sent: false, error: `Erro EmailJS (HTTP ${res.status}): ${text}` }, 200);
    }

    return jsonResponse({ sent: true, emailId: text || 'emailjs-ok', recipient: student.email });
  } catch (err) {
    return jsonResponse({ sent: false, error: err instanceof Error ? err.message : 'Erro interno.' }, 200);
  }
});
