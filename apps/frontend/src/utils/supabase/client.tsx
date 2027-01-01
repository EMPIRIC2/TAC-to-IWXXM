/**
 * Supabase client initialization — uses runtime config when available.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { getSupabasePublishableKey, getSupabaseUrl } from '../runtime-config';

let client: SupabaseClient | null = null;

/**
 * Function `buildClient`.
 */
function buildClient(): SupabaseClient {
  const supabaseUrl = getSupabaseUrl();
  const supabaseAnonKey = getSupabasePublishableKey();

  if (!supabaseUrl || !supabaseAnonKey) {
    console.error(
      'Missing Supabase configuration. Set /config.json or VITE_SUPABASE_URL + VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY',
    );
  }

  // eslint-disable-next-line @typescript-eslint/no-unsafe-return -- the package types tables as any
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
    },
  });
}

/**
 * Lazily construct the singleton Supabase browser client.
 * @example
 * const _ = true;
 */
export function getSupabaseClient(): SupabaseClient {
  client ??= buildClient();
  return client;
}
