import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

function createOfflineStub(): SupabaseClient {
  const notConfiguredError = {
    message: 'Supabase non configuré (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY manquants).',
  };

  const makeQuery = (): unknown => {
    let isMutation = false;
    const readResult = () => (isMutation ? { data: null, error: notConfiguredError } : { data: [], error: null });
    const singleResult = () => (isMutation ? { data: null, error: notConfiguredError } : { data: null, error: null });
    const builder: Record<string, unknown> = {
      select: () => builder,
      insert: () => {
        isMutation = true;
        return builder;
      },
      update: () => {
        isMutation = true;
        return builder;
      },
      upsert: () => {
        isMutation = true;
        return builder;
      },
      delete: () => {
        isMutation = true;
        return builder;
      },
      eq: () => builder,
      neq: () => builder,
      in: () => builder,
      or: () => builder,
      order: () => builder,
      limit: () => builder,
      maybeSingle: () => Promise.resolve(singleResult()),
      single: () => Promise.resolve(singleResult()),
      then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
        Promise.resolve(readResult()).then(resolve, reject),
    };
    return builder;
  };

  const makeChannel = () => {
    const channel: Record<string, unknown> = {
      on: () => channel,
      subscribe: (cb?: (status: string) => void) => {
        cb?.('SUBSCRIBED');
        return channel;
      },
      send: () => Promise.resolve('ok'),
      track: () => Promise.resolve('ok'),
      presenceState: () => ({}),
      unsubscribe: () => Promise.resolve('ok'),
    };
    return channel;
  };

  const stub = {
    from: () => makeQuery(),
    rpc: () => Promise.resolve({ data: null, error: notConfiguredError }),
    channel: () => makeChannel(),
    removeChannel: () => Promise.resolve('ok'),
    auth: {
      getUser: () => Promise.resolve({ data: { user: null }, error: null }),
      getSession: () => Promise.resolve({ data: { session: null }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }),
      signInWithPassword: () => Promise.resolve({ data: { user: null, session: null }, error: notConfiguredError }),
      signUp: () => Promise.resolve({ data: { user: null, session: null }, error: notConfiguredError }),
      updateUser: () => Promise.resolve({ data: { user: null }, error: notConfiguredError }),
      signOut: () => Promise.resolve({ error: null }),
    },
    storage: {
      from: () => ({
        upload: () => Promise.resolve({ data: null, error: notConfiguredError }),
        remove: () => Promise.resolve({ data: null, error: null }),
        createSignedUrl: () => Promise.resolve({ data: null, error: notConfiguredError }),
      }),
    },
  };

  return stub as unknown as SupabaseClient;
}

if (!isSupabaseConfigured) {
  console.warn('[AI Studio] Supabase env vars missing — running in offline mode. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to connect.');
}

export const supabase: SupabaseClient = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : createOfflineStub();
