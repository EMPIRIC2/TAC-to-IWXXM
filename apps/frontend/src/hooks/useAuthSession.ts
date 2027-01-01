/**
 * The Supabase session of this browser. Supabase stores it, renews it and
 * tells every tab; the app keeps no copy of the tokens.
 * [Corpus: product §F31]
 */

import type { Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';

import { getSupabaseClient } from '@/utils/supabase/client';
import { resetWorkStore } from '@/utils/workStore';

/**
 * Follow the sign-in. Work of the account leaves the tab when it ends.
 *
 * @returns Current session, or null for a guest
 * @example
 * // const session = useAuthSession();
 */
export function useAuthSession(): Session | null {
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    try {
      const { data } = getSupabaseClient().auth.onAuthStateChange((event, next) => {
        if (event === 'SIGNED_OUT') {
          resetWorkStore();
        }
        setSession(next);
      });
      return () => data.subscription.unsubscribe();
    } catch (error) {
      // No Supabase URL or key: the app works without accounts.
      console.error('Sign-in is not available:', error);
      return undefined;
    }
  }, []);

  return session;
}
