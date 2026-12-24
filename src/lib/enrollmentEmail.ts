import { supabase } from './supabase';

export interface ApprovalEmailResult {
  sent: boolean;
  recipient?: string;
  error?: string;
}

/**
 * Aciona a Edge Function `send-enrollment-email` logo após o admin aprovar uma solicitação.
 * Nunca lança exceção — retorna `{ sent, error }` para o admin receber feedback claro
 * sem desfazer nem bloquear a aprovação já gravada no banco de dados.
 */
export async function sendEnrollmentApprovalEmail(enrollmentId: string): Promise<ApprovalEmailResult> {
  try {
    const { data, error } = await supabase.functions.invoke('send-enrollment-email', {
      body: { enrollmentId },
    });

    if (error) {
      return {
        sent: false,
        error: error.message || 'Edge Function de e-mail indisponível ou não publicada.',
      };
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
