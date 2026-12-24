import { supabase } from './supabase';

export interface ApprovalEmailResult {
  sent: boolean;
  recipient?: string;
  error?: string;
}

/**
 * Aciona a Edge Function `send-enrollment-email` logo após o admin aprovar uma solicitação.
 * Nunca lança exceção — retorna `{ sent, error }` com diagnóstico claro (inclusive status HTTP
 * e corpo JSON real em caso de erro non-2xx) sem desfazer a aprovação gravada no banco.
 */
export async function sendEnrollmentApprovalEmail(enrollmentId: string): Promise<ApprovalEmailResult> {
  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    const { data, error } = await supabase.functions.invoke('send-enrollment-email', {
      body: { enrollmentId },
      headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : undefined,
    });

    if (error) {
      let detail = error.message || 'Edge Function de e-mail indisponível ou não publicada.';
      const ctx = (error as { context?: Response }).context;
      if (ctx && typeof ctx.status === 'number') {
        let bodyMsg = '';
        try {
          const text = await ctx.clone().text();
          try {
            const parsed = JSON.parse(text) as { error?: string; message?: string; msg?: string };
            bodyMsg = parsed.error || parsed.message || parsed.msg || text;
          } catch {
            bodyMsg = text;
          }
        } catch {
          /* ignore */
        }

        if (ctx.status === 401) {
          detail = `HTTP 401 (${bodyMsg || 'Invalid JWT'}) — desative "Verify JWT with legacy secret" em Edge Functions → send-enrollment-email → Details.`;
        } else if (ctx.status === 404) {
          detail = `HTTP 404 — a função "send-enrollment-email" não foi encontrada no Supabase (verifique o nome exato).`;
        } else {
          detail = `HTTP ${ctx.status}${bodyMsg ? `: ${bodyMsg}` : ''}`;
        }
      }
      return { sent: false, error: detail };
    }

    const res = (data ?? {}) as { sent?: boolean; recipient?: string; error?: string };
    if (res.sent) {
      return { sent: true, recipient: res.recipient };
    }
    return {
      sent: false,
      error: res.error || 'O provedor de e-mail não confirmou o envio.',
    };
  } catch (err) {
    return {
      sent: false,
      error: err instanceof Error ? err.message : 'Falha de rede ao acionar o envio de e-mail.',
    };
  }
}
