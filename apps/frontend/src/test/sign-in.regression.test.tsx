/**
 * Sign-in, run through the whole app with the real Supabase client. Only the
 * network is faked. [Corpus: product §F31] [Corpus: fr FR-098]
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import App from '@/app/App';
import { resetWorkbenchTestStorage } from '@/test/resetWorkbenchTestStorage';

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

describe('sign-in', () => {
  beforeEach(() => {
    resetWorkbenchTestStorage();
    window.history.replaceState({}, '', '/');
  });
  afterEach(() => {
    vi.unstubAllGlobals();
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
});
