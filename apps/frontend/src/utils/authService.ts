/**
 * Auth Service — browser Supabase Auth (FE-direct).
 *
 * Login/register/confirm/logout talk to Supabase via `@supabase/supabase-js`.
 * Supabase keeps the session; `hooks/useAuthSession` follows it.
 */

import type { AuthError, EmailOtpType, Session, User } from '@supabase/supabase-js';

import { removeStoredSignIn } from './keepSignedIn';
import { getSupabasePublishableKey, getSupabaseUrl } from './runtime-config';
import { getSupabaseClient } from './supabase/client';

/** Operator-facing message when Auth bootstrap is missing (F21 / F31). */
export const AUTH_BOOTSTRAP_MISSING_MESSAGE =
  'Sign-in is unavailable: Auth is not configured (missing Supabase publishable key).';

/**
 * Fail closed when Supabase URL or publishable key is missing.
 * Prevents empty-apikey 401s that look like credential failures.
 */
function assertAuthBootstrap(): void {
  if (!getSupabaseUrl().trim() || !getSupabasePublishableKey().trim()) {
    throw new Error(AUTH_BOOTSTRAP_MISSING_MESSAGE);
  }
}

/**
 * Type `AuthUser`.
 * @example
 * const _ = true;
 */
export interface AuthUser {
  id: string;
  email: string;
  metadata: {
    name?: string;
    username?: string;
    [key: string]: unknown;
  };
}

/**
 * Type `AuthResponse`.
 * @example
 * const _ = true;
 */
export interface AuthResponse {
  user: AuthUser;
  session: Session | null;
}

/**
 * Type `RegisterRequest`.
 * @example
 * const _ = true;
 */
export interface RegisterRequest {
  email: string;
  password: string;
  name?: string;
  username?: string;
}

/**
 * Type `LoginRequest`.
 * @example
 * const _ = true;
 */
export interface LoginRequest {
  email: string;
  password: string;
}

/** Map a Supabase user to the operator AuthUser shape. */
function mapUser(user: User | null | undefined): AuthUser {
  return {
    id: user?.id || '',
    email: user?.email || '',
    metadata: (user?.user_metadata || {}) as AuthUser['metadata'],
  };
}

/** Prefer Supabase error text; otherwise use the fallback. */
function authErrorMessage(error: AuthError | null, fallback: string): string {
  const message = error?.message?.trim();
  return message || fallback;
}

/**
 * Register a new user via Supabase Auth.
 * @example
 * const _ = true;
 */
export async function register(data: RegisterRequest): Promise<AuthResponse> {
  assertAuthBootstrap();
  const metadata: Record<string, string> = {};
  if (data.name) metadata.name = data.name;
  if (data.username) metadata.username = data.username;

  const { data: result, error } = await getSupabaseClient().auth.signUp({
    email: data.email,
    password: data.password,
    options: Object.keys(metadata).length ? { data: metadata } : undefined,
  });
  if (error) {
    throw new Error(authErrorMessage(error, 'Registration failed'));
  }

  return { user: mapUser(result.user), session: result.session };
}

/**
 * Send the verification email of a new account again.
 * @throws Error with the Auth message when it is not sent
 * @example
 * const _ = true;
 */
export async function resendVerificationEmail(email: string): Promise<void> {
  const { error } = await getSupabaseClient().auth.resend({ type: 'signup', email });
  if (error) {
    throw new Error(authErrorMessage(error, 'The email could not be sent. Try again.'));
  }
}

/**
 * Confirm email (or recovery) using the token_hash from the Auth email link.
 * @example
 * const _ = true;
 */
export async function confirmEmail(data: {
  token_hash: string;
  type?: string;
}): Promise<AuthResponse> {
  const type = (data.type || 'email') as EmailOtpType;
  const { data: result, error } = await getSupabaseClient().auth.verifyOtp({
    token_hash: data.token_hash,
    type,
  });
  if (error) {
    throw new Error(authErrorMessage(error, 'Email confirmation failed'));
  }
  return { user: mapUser(result.user), session: result.session };
}

/**
 * Sign in from a link that has the session in its fragment (`#access_token=…`).
 * The Supabase client reads the fragment itself.
 * @throws Error with a sentence for the page when the link gave no session
 * @example
 * const _ = true;
 */
export async function signInFromUrl(): Promise<Session> {
  const { data } = await getSupabaseClient().auth.getSession();
  if (!data.session) {
    throw new Error('Invalid callback URL. Please try again.');
  }
  return data.session;
}

/**
 * Login with email and password via Supabase Auth.
 * @example
 * const _ = true;
 */
export async function login(data: LoginRequest): Promise<AuthResponse> {
  assertAuthBootstrap();
  const { data: result, error } = await getSupabaseClient().auth.signInWithPassword({
    email: data.email,
    password: data.password,
  });
  if (error) {
    throw new Error(authErrorMessage(error, 'Login failed'));
  }
  return { user: mapUser(result.user), session: result.session };
}

/**
 * End the sign-in on this device, also when Supabase cannot be reached.
 * @example
 * const _ = true;
 */
export async function logout(): Promise<void> {
  removeStoredSignIn();
  // No session is left to end on the server: this tells every tab.
  await getSupabaseClient().auth.signOut({ scope: 'local' });
}

/**
 * Request a password reset email.
 * @example
 * const _ = true;
 */
export async function requestPasswordReset(
  email: string,
): Promise<{ message: string }> {
  const { error } = await getSupabaseClient().auth.resetPasswordForEmail(email);
  if (error) {
    throw new Error(authErrorMessage(error, 'Failed to request password reset'));
  }
  return { message: 'Password reset email sent' };
}
