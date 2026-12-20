import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { localSupabaseClient } from './localSupabase';

const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();
const forceLocal = (import.meta.env.VITE_LOCAL_MODE as string | undefined) === 'true';

const hasRealCredentials = Boolean(
  url &&
    anonKey &&
    !url.includes('SEU-PROJETO.supabase.co') &&
    !url.includes('placeholder.supabase.co') &&
    anonKey !== 'sua-chave-anon-publica',
);

export const isSupabaseConfigured = hasRealCredentials && !forceLocal;
export const isLocalMode = !isSupabaseConfigured;

export const supabase: SupabaseClient = isLocalMode
  ? (localSupabaseClient as unknown as SupabaseClient)
  : createClient(url!, anonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
