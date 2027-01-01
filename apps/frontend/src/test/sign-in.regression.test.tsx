/**
 * Sign-in, run through the whole app with the real Supabase client. Only the
 * network is faked. [Corpus: product §F31] [Corpus: fr FR-098]
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import App from '@/app/App';
import { resetWorkbenchTestStorage } from '@/test/resetWorkbenchTestStorage';
import { rememberKeepSignedIn } from '@/utils/keepSignedIn';
import { clearLocalData } from '@/utils/localData';
import * as client from '@/utils/supabase/client';

const EMAIL = 'pilot@met-office.example';

/** Token with the three parts that supabase-js asks for. */
const jwt = (name: string) => {
  const part = (value: unknown) => btoa(JSON.stringify(value)).replace(/=+$/, '');
  return `${part({ alg: 'HS256' })}.${part({ sub: 'u1', name })}.c2ln`;
};

const session = (name: string, secondsLeft = 3600) => ({
  access_token: jwt(name),
  refresh_token: `refresh-${name}`,
  token_type: 'bearer',
  expires_in: secondsLeft,
  expires_at: Math.floor(Date.now() / 1000) + secondsLeft,
  user: { id: 'u1', email: EMAIL, user_metadata: {}, app_metadata: {} },
});

interface Call {
  method: string;
  path: string;
  body: unknown;
  bearer: string | null;
}

/** Answer Supabase calls by "METHOD /path"; every other call gets a 404. */
function fakeNetwork(answers: Record<string, unknown>): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input), 'http://localhost');
    const method = init.method ?? 'GET';
    calls.push({
      method,
      path: `${url.pathname}${url.search}`,
      body: typeof init.body === 'string' ? JSON.parse(init.body) : null,
      bearer: new Headers(init.headers).get('Authorization'),
    });
    const key = `${method} ${url.pathname}`;
    return key in answers
      ? Response.json(answers[key] ?? {})
      : Response.json({ message: 'not found' }, { status: 404 });
  });
  return calls;
}

/** Sign in from the side menu. */
async function signIn(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByTestId('sign-in-button'));
  await user.type(screen.getByLabelText('Email'), EMAIL);
  await user.type(screen.getByLabelText('Password'), 'secret1');
  await user.click(screen.getByRole('button', { name: 'Sign in to account' }));
  await screen.findByTestId('logout-button');
}

/** Open Create account and fill it in. */
async function fillRegisterPage(user: ReturnType<typeof userEvent.setup>) {
  window.history.replaceState({}, '', '/register');
  render(<App />);
  await user.type(screen.getByLabelText('Email'), EMAIL);
  await user.type(screen.getByLabelText('Password'), 'secret1');
  await user.type(screen.getByLabelText('Type the password again'), 'secret1');
  await user.click(screen.getByLabelText('Accept terms and conditions'));
}

describe('sign-in', () => {
  beforeEach(() => {
    resetWorkbenchTestStorage();
    window.history.replaceState({}, '', '/');
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('sets a new password after a recovery link, with no token in the URL', async () => {
    const user = userEvent.setup();
    const calls = fakeNetwork({
      'POST /auth/v1/verify': session('recovery'),
      'PUT /auth/v1/user': session('recovery').user,
    });
    window.history.replaceState({}, '', '/auth/callback?token_hash=h1&type=recovery');
    render(<App />);

    await user.type(await screen.findByLabelText('New password'), 'secret2');
    expect(window.location.href).not.toMatch(/token/);
    await user.type(screen.getByLabelText('Type the new password again'), 'secret2');
    await user.click(screen.getByRole('button', { name: 'Save password' }));

    expect(await screen.findByTestId('convert-shell')).toBeInTheDocument();
    expect(screen.getByTestId('logout-button')).toBeInTheDocument();
    const change = calls.find((call) => call.method === 'PUT');
    expect(change?.body).toMatchObject({ password: 'secret2' });
  });

  it('asks the operator to sign in after they say the email is verified', async () => {
    const user = userEvent.setup();
    fakeNetwork({ 'POST /auth/v1/signup': { ...session('new').user } });
    await fillRegisterPage(user);
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    await user.click(
      await screen.findByRole('button', { name: "I've verified my email" }),
    );

    expect(
      await screen.findByTestId('login-view', {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('logout-button')).not.toBeInTheDocument();
  });

  it('sends the verification email again through Supabase', async () => {
    const calls = fakeNetwork({
      'POST /auth/v1/signup': { ...session('new').user },
      'POST /auth/v1/resend': {},
    });
    const user = userEvent.setup();
    await fillRegisterPage(user);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    await screen.findByRole('button', { name: "I've verified my email" });
    for (let second = 0; second <= 60; second += 1) {
      await vi.advanceTimersByTimeAsync(1000);
    }
    fireEvent.click(screen.getByRole('button', { name: 'Resend verification email' }));
    await waitFor(() =>
      expect(calls.find((call) => call.path === '/auth/v1/resend')?.body).toMatchObject(
        { email: EMAIL, type: 'signup' },
      ),
    );
  });

  it('keeps this device signed in after "Sign out other devices"', async () => {
    const user = userEvent.setup();
    const calls = fakeNetwork({
      'POST /auth/v1/token': session('first'),
      'POST /auth/v1/logout': {},
    });
    render(<App />);
    await signIn(user);
    await user.click(screen.getByTestId('logout-button'));
    await user.click(screen.getByRole('button', { name: 'Sign out other devices' }));
    await new Promise((resolve) => setTimeout(resolve, 800));

    expect(screen.getByTestId('logout-button')).toBeInTheDocument();
    expect(
      calls.filter((call) => call.path.startsWith('/auth/v1/logout')),
    ).toMatchObject([{ path: '/auth/v1/logout?scope=others' }]);
  });

  it('sends the renewed token after Supabase renews the sign-in', async () => {
    const user = userEvent.setup();
    const answers: Record<string, unknown> = {
      'POST /auth/v1/token': session('first'),
      'GET /api/v1/work-sessions': { items: [], total: 0 },
    };
    const calls = fakeNetwork(answers);
    render(<App />);
    await signIn(user);
    answers['POST /auth/v1/token'] = session('renewed');
    await act(async () => {
      await client.getSupabaseClient().auth.refreshSession();
    });
    calls.length = 0;
    await user.click(screen.getByRole('link', { name: 'History' }));

    await waitFor(() =>
      expect(
        calls.find((call) => call.path.startsWith('/api/v1/work-sessions'))?.bearer,
      ).toBe(`Bearer ${jwt('renewed')}`),
    );
  });

  it('renews a stored sign-in that expired while the app was closed', async () => {
    fakeNetwork({ 'POST /auth/v1/token': session('renewed') });
    const old = session('old', -60);
    localStorage.setItem('sb-example-auth-token', JSON.stringify(old));
    // The copy that earlier versions kept.
    localStorage.setItem('access_token', old.access_token);
    localStorage.setItem('expires_at', String(old.expires_at));
    render(<App />);

    expect(await screen.findByTestId('logout-button')).toBeInTheDocument();
    expect(screen.getByTestId('shell-account-card')).toHaveTextContent(EMAIL);
    expect(localStorage.getItem('access_token')).toBeNull();
  });

  it('ends a sign-in that was not to be kept after the browser closes', async () => {
    fakeNetwork({});
    localStorage.setItem('sb-example-auth-token', JSON.stringify(session('old')));
    rememberKeepSignedIn(false);
    sessionStorage.clear();
    render(<App />);

    expect(await screen.findByTestId('sign-in-button')).toBeInTheDocument();
    expect(localStorage.getItem('sb-example-auth-token')).toBeNull();
  });

  it('keeps the sign-in when the operator clears their data', async () => {
    const user = userEvent.setup();
    const answers = { 'POST /auth/v1/token': session('first') };
    fakeNetwork(answers);
    const { unmount } = render(<App />);
    await signIn(user);
    await clearLocalData();
    unmount();
    render(<App />);

    expect(await screen.findByTestId('logout-button')).toBeInTheDocument();
  });

  it('signs out from Profile when Supabase cannot be reached', async () => {
    const user = userEvent.setup();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const answers: Record<string, unknown> = {
      'POST /auth/v1/token': session('first'),
    };
    fakeNetwork(answers);
    render(<App />);
    await signIn(user);
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('offline')));
    await user.click(screen.getByTestId('shell-tool-profile'));
    await user.click(await screen.findByTestId('profile-sign-out'));

    expect(await screen.findByTestId('sign-in-button')).toBeInTheDocument();
    expect(localStorage.getItem('sb-example-auth-token')).toBeNull();
  });

  it('works for guests when Supabase is not configured', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(client, 'getSupabaseClient').mockImplementation(() => {
      throw new Error('supabaseUrl is required.');
    });
    render(<App />);

    expect(await screen.findByTestId('convert-shell')).toBeInTheDocument();
    expect(log).toHaveBeenCalledWith('Sign-in is not available:', expect.any(Error));
  });
});
