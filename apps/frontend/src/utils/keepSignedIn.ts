/**
 * "Keep me signed in on this device". When it is off, the sign-in lasts
 * until the browser closes: a marker in session storage shows the browser
 * session is the same one; without it, the stored sign-in is removed.
 * [Corpus: fr FR-098] [Corpus: ui-style §Sign in]
 */

/** Local key: the last sign-in asked to end with the browser session. */
export const SESSION_ONLY_KEY = 'tac-to-iwxxm.sign-in-session-only';

/** Session key: this browser session made the sign-in. */
export const SESSION_MARK_KEY = 'tac-to-iwxxm.sign-in-session';

/** Token copies that earlier versions kept. */
const OLD_TOKEN_KEYS = ['access_token', 'refresh_token', 'expires_at'];

/** Key of the session that Supabase stores. */
const SESSION_KEY_PATTERN = /^sb-.*-auth-token$/;

/**
 * Remember the choice made at sign-in.
 *
 * @param keep - Keep me signed in on this device
 * @example
 * const _ = true;
 */
export function rememberKeepSignedIn(keep: boolean): void {
  try {
    if (keep) {
      localStorage.removeItem(SESSION_ONLY_KEY);
    } else {
      localStorage.setItem(SESSION_ONLY_KEY, '1');
      sessionStorage.setItem(SESSION_MARK_KEY, '1');
    }
  } catch {
    // Storage blocked: the sign-in itself is not stored either.
  }
}

/**
 * Remove the stored session.
 * @example
 * const _ = true;
 */
export function removeStoredSignIn(): void {
  try {
    for (const key of Object.keys(localStorage)) {
      if (SESSION_KEY_PATTERN.test(key)) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    // Storage blocked: the sign-in is not stored.
  }
}

/**
 * At start: remove a session-only sign-in left from a closed browser, and
 * the token copies of earlier versions.
 *
 * @returns True when a sign-in was removed
 * @example
 * const _ = true;
 */
export function endExpiredSessionOnlySignIn(): boolean {
  try {
    for (const key of OLD_TOKEN_KEYS) {
      localStorage.removeItem(key);
    }
    if (
      localStorage.getItem(SESSION_ONLY_KEY) !== '1' ||
      sessionStorage.getItem(SESSION_MARK_KEY) === '1'
    ) {
      return false;
    }
    localStorage.removeItem(SESSION_ONLY_KEY);
    removeStoredSignIn();
    return true;
  } catch {
    return false;
  }
}
