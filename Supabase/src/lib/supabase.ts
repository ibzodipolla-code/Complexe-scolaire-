import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let sessionToken: string | null = null;

export function setSupabaseSessionToken(token: string | null): void {
  sessionToken = token;
}

export function getSupabaseSessionToken(): string | null {
  return sessionToken;
}

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

export function isSupabaseConfigured(): boolean {
  return Boolean(supabaseUrl && supabaseAnonKey && !supabaseUrl.includes('votre-projet'));
}

const effectiveUrl = supabaseUrl || 'https://placeholder.supabase.co';
const effectiveKey = supabaseAnonKey || 'placeholder-anon-key';

export const supabase: SupabaseClient = createClient(effectiveUrl, effectiveKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
  global: {
    fetch: (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      if (sessionToken) {
        headers.set('x-csse-session', sessionToken);
      }
      return fetch(input, { ...init, headers });
    },
  },
});
