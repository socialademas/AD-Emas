import { supabase } from './supabase';

/**
 * Registra uma atividade manual complementar na tabela `activity_logs` via RPC segura
 * (`log_activity`, SECURITY DEFINER). Operações CRUD principais já são auditadas
 * automaticamente por triggers no PostgreSQL.
 * Nunca lança exceção para não interromper o fluxo principal do usuário.
 */
export async function logActivity(params: {
  action: string;
  entityType: string;
  entityId?: string | null;
  entityLabel?: string | null;
  details?: Record<string, unknown>;
}): Promise<void> {
  try {
    await supabase.rpc('log_activity', {
      p_action: params.action,
      p_entity_type: params.entityType,
      p_entity_id: params.entityId ?? null,
      p_entity_label: params.entityLabel ?? null,
      p_details: params.details ?? {},
    });
  } catch {
    /* falha silenciosa se a migration de logs ainda não tiver sido aplicada */
  }
}
