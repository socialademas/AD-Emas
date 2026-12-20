import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { localSupabaseClient } from './localSupabase';

function cleanEnvValue(raw: string | undefined, varName: string): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(new RegExp(`^${varName}\\s*=\\s*`, 'i'), '')
    .replace(/^['"]|['"]$/g, '')
    .trim();
}

const url = cleanEnvValue(import.meta.env.VITE_SUPABASE_URL as string | undefined, 'VITE_SUPABASE_URL');
const anonKey = cleanEnvValue(import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined, 'VITE_SUPABASE_ANON_KEY');
const forceLocal = (import.meta.env.VITE_LOCAL_MODE as string | undefined) === 'true';

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const hasRealCredentials = Boolean(
  url &&
    anonKey &&
    isValidHttpUrl(url) &&
    !url.includes('SEU-PROJETO.supabase.co') &&
    !url.includes('placeholder.supabase.co') &&
    !anonKey.startsWith('http') &&
    anonKey !== 'sua-chave-anon-publica',
);

function buildClient(): { client: SupabaseClient; local: boolean } {
  if (!hasRealCredentials || forceLocal) {
    return { client: localSupabaseClient as unknown as SupabaseClient, local: true };
  }
  try {
    return {
      client: createClient(url, anonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      }),
      local: false,
    };
  } catch (err) {
    console.error('[Supabase] Falha ao inicializar cliente, ativando Modo Local:', err);
    return { client: localSupabaseClient as unknown as SupabaseClient, local: true };
  }
}

const initialized = buildClient();

export const isLocalMode = initialized.local;
export const isSupabaseConfigured = !initialized.local;
export const supabase: SupabaseClient = initialized.client;
