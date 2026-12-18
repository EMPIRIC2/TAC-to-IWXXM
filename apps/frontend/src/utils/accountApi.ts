/**
 * Account actions for the Profile page: read and change details, change
 * password, sign out everywhere, and delete the account. Details and
 * password go through Supabase Auth; delete goes through the API, which
 * removes synced history and then the Auth user.
 * [Corpus: fr FR-098] [Corpus: tech-spec TR-18] [Corpus: api §Account]
 */

import { apiUrl, productApiHeaders } from './apiBase';
import { getAccessToken } from './authService';
import { getSupabaseClient } from './supabase/client';

/** Shortest password Auth accepts here (matches Create account). */
export const MIN_PASSWORD_LENGTH = 6;

/** Longest name or organisation kept. */
export const MAX_DETAIL_LENGTH = 120;

/**
 * Account details shown on Profile.
 * @example
 * const _ = true;
 */
export interface AccountDetails {
  name: string;
  email: string;
  organisation: string;
  /** When the password was last changed in this app (ISO), or null. */
  passwordChangedAt: string | null;
  /** When this device signed in (ISO), or null. */
  lastSignInAt: string | null;
}

/**
 * Text field of user metadata, or ''.
 */
function metaText(meta: Record<string, unknown>, key: string): string {
  const value = meta[key];
  return typeof value === 'string' ? value : '';
}

/**
 * Read the signed-in account.
 *
 * @returns Details from Auth
 * @throws Error when not signed in or Auth fails
 * @example
 * const _ = true;
 */
export async function loadAccountDetails(): Promise<AccountDetails> {
  const token = getAccessToken();
  if (!token) {
    throw new Error('Not signed in');
  }
  const { data, error } = await getSupabaseClient().auth.getUser(token);
  if (error || !data.user) {
    throw new Error('Your account could not be loaded.');
  }
  const meta = (data.user.user_metadata ?? {}) as Record<string, unknown>;
  const changed = metaText(meta, 'password_changed_at');
  return {
    name: metaText(meta, 'name'),
    email: data.user.email ?? '',
    organisation: metaText(meta, 'organisation'),
    passwordChangedAt: changed || null,
    lastSignInAt: data.user.last_sign_in_at ?? null,
  };
}

/**
 * Check details before they are sent.
 *
 * @param details - Name, email and organisation
 * @returns Error sentence, or null when they are fine
 * @example
 * const _ = true;
 */
export function validateDetails(
  details: Pick<AccountDetails, 'name' | 'email' | 'organisation'>,
): string | null {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email.trim())) {
    return 'Enter an email address, for example name@met-office.example.';
  }
  if (
    details.name.length > MAX_DETAIL_LENGTH ||
    details.organisation.length > MAX_DETAIL_LENGTH
  ) {
    return `Name and organisation can be at most ${MAX_DETAIL_LENGTH} characters.`;
  }
  return null;
}

/**
 * Save name and organisation, and change the email when it is new.
 *
 * @param details - New details
 * @param currentEmail - Email now on the account
 * @returns Whether Auth sent a confirmation for a new email
 * @throws Error with the Auth message when it fails
 * @example
 * const _ = true;
 */
export async function saveAccountDetails(
  details: Pick<AccountDetails, 'name' | 'email' | 'organisation'>,
  currentEmail: string,
): Promise<{ emailConfirmationSent: boolean }> {
  const email = details.email.trim();
  const emailChanged = email.toLowerCase() !== currentEmail.toLowerCase();
  const { error } = await getSupabaseClient().auth.updateUser({
    ...(emailChanged ? { email } : {}),
    data: { name: details.name.trim(), organisation: details.organisation.trim() },
  });
  if (error) {
    throw new Error(error.message || 'Your details could not be saved.');
  }
  return { emailConfirmationSent: emailChanged };
}

/**
 * Check a new password.
 *
 * @param password - New password
 * @param confirm - Typed again
 * @returns Error sentence, or null
 * @example
 * const _ = true;
 */
export function validateNewPassword(password: string, confirm: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  return password === confirm ? null : 'The two passwords are not the same.';
}

/**
 * Change the password and record when.
 *
 * @param password - New password
 * @param now - Time of the change
 * @throws Error with the Auth message when it fails
 * @example
 * const _ = true;
 */
export async function changePassword(
  password: string,
  now: Date = new Date(),
): Promise<void> {
  const { error } = await getSupabaseClient().auth.updateUser({
    password,
    data: { password_changed_at: now.toISOString() },
  });
  if (error) {
    throw new Error(error.message || 'Your password could not be changed.');
  }
}

/**
 * Delete the account: synced history first, then the Auth user (on the API).
 *
 * @param accessToken - Bearer token of the signed-in operator
 * @param clientId - Browser's analytics id, so its collected data goes too
 * @returns Number of synced reports deleted
 * @throws Error with a sentence for the page when it fails
 * @example
 * const _ = true;
 */
export async function deleteAccount(
  accessToken: string,
  clientId: string,
): Promise<{ deletedWorkSessions: number }> {
  let response: Response;
  try {
    response = await fetch(
      apiUrl(`/account?client_id=${encodeURIComponent(clientId)}`),
      {
        method: 'DELETE',
        headers: productApiHeaders({ Authorization: `Bearer ${accessToken}` }),
      },
    );
  } catch {
    throw new Error('The service could not be reached. Your account was not deleted.');
  }
  if (response.status === 401) {
    throw new Error(
      'Your sign-in has expired. Sign in again, then delete the account.',
    );
  }
  if (!response.ok) {
    throw new Error(
      'Your account could not be deleted. Nothing was removed. Try again later.',
    );
  }
  const body = (await response.json()) as { deleted_work_sessions?: number };
  return { deletedWorkSessions: body.deleted_work_sessions ?? 0 };
}

/**
 * Two-letter initials for the avatar.
 *
 * @param name - Display name
 * @param email - Email when there is no name
 * @returns One or two capital letters
 * @example
 * const _ = true;
 */
export function initialsFor(name: string, email: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  // Whole characters, so an emoji is not split into half surrogates.
  const chars = (word: string) => Array.from(word);
  if (words.length >= 2) {
    return `${chars(words[0]!)[0]}${chars(words[words.length - 1]!)[0]}`.toUpperCase();
  }
  const source = words[0] ?? email.trim();
  return (chars(source).slice(0, 2).join('') || '?').toUpperCase();
}
