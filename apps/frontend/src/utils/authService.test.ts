import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  AUTH_BOOTSTRAP_MISSING_MESSAGE,
  confirmEmail,
  login,
  logout,
  register,
  requestPasswordReset,
  resendVerificationEmail,
  signInFromUrl,
} from './authService';

const mockSession = {
  access_token: 'access-token',
  refresh_token: 'refresh-token',
  expires_at: Math.floor(Date.now() / 1000) + 3600,
};

const mockUser = {
  id: 'user-1',
  email: 'pilot@example.com',
  user_metadata: { name: 'Pilot' },
};

const authMock = {
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  signOut: vi.fn(),
  verifyOtp: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  getSession: vi.fn(),
  resend: vi.fn(),
};

const bootstrapMock = vi.hoisted(() => ({
  url: 'https://project.supabase.co',
  publishableKey: 'sb_publishable_test',
}));

vi.mock('./runtime-config', () => ({
  getSupabaseUrl: () => bootstrapMock.url,
  getSupabasePublishableKey: () => bootstrapMock.publishableKey,
}));

vi.mock('./supabase/client', () => ({
  getSupabaseClient: () => ({ auth: authMock }),
}));

describe('authService', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    bootstrapMock.url = 'https://project.supabase.co';
    bootstrapMock.publishableKey = 'sb_publishable_test';
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('returns the user and session on login success', async () => {
    authMock.signInWithPassword.mockResolvedValue({
      data: { user: mockUser, session: mockSession },
      error: null,
    });

    const result = await login({ email: mockUser.email, password: 'Password123!' });

    expect(result.user.email).toBe(mockUser.email);
    expect(result.session).toBe(mockSession);
  });

  it('login fails closed when publishable key is missing', async () => {
    bootstrapMock.publishableKey = '';
    await expect(
      login({ email: mockUser.email, password: 'Password123!' }),
    ).rejects.toThrow(AUTH_BOOTSTRAP_MISSING_MESSAGE);
    expect(authMock.signInWithPassword).not.toHaveBeenCalled();
  });

  it('register fails closed when Supabase URL is missing', async () => {
    bootstrapMock.url = '';
    await expect(
      register({ email: mockUser.email, password: 'Password123!' }),
    ).rejects.toThrow(AUTH_BOOTSTRAP_MISSING_MESSAGE);
    expect(authMock.signUp).not.toHaveBeenCalled();
  });

  it('confirmEmail returns the session', async () => {
    authMock.verifyOtp.mockResolvedValue({
      data: { user: mockUser, session: mockSession },
      error: null,
    });

    const result = await confirmEmail({ token_hash: 'hash123', type: 'email' });
    expect(result.session).toBe(mockSession);
  });

  it('confirmEmail defaults type to email', async () => {
    authMock.verifyOtp.mockResolvedValue({
      data: { user: mockUser, session: null },
      error: null,
    });

    await confirmEmail({ token_hash: 'hash123' });
    expect(authMock.verifyOtp).toHaveBeenCalledWith({
      token_hash: 'hash123',
      type: 'email',
    });
  });

  it('confirmEmail surfaces message on failure', async () => {
    authMock.verifyOtp.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: 'bad hash' },
    });

    await expect(confirmEmail({ token_hash: 'bad' })).rejects.toThrow('bad hash');
  });

  it('confirmEmail falls back when error has empty message', async () => {
    authMock.verifyOtp.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: '' },
    });

    await expect(confirmEmail({ token_hash: 'bad' })).rejects.toThrow(
      'Email confirmation failed',
    );
  });

  it('falls back to default register message when error has no message', async () => {
    authMock.signUp.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: '' },
    });

    await expect(
      register({ email: mockUser.email, password: 'Password123!' }),
    ).rejects.toThrow('Registration failed');
  });

  it('falls back to default login message when error has no message', async () => {
    authMock.signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: '' },
    });

    await expect(
      login({ email: mockUser.email, password: 'Password123!' }),
    ).rejects.toThrow('Login failed');
  });

  it('returns service detail on register failure', async () => {
    authMock.signUp.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: 'Email already exists' },
    });

    await expect(
      register({ email: mockUser.email, password: 'Password123!', name: 'Pilot' }),
    ).rejects.toThrow('Email already exists');
  });

  it('registers with a name', async () => {
    authMock.signUp.mockResolvedValue({
      data: { user: mockUser, session: mockSession },
      error: null,
    });

    await register({ email: mockUser.email, password: 'Password123!', name: 'Pilot' });

    expect(authMock.signUp).toHaveBeenCalledWith(
      expect.objectContaining({
        email: mockUser.email,
        options: { data: { name: 'Pilot' } },
      }),
    );
  });

  it('registers with a username; a user without fields gives empty ones', async () => {
    authMock.signUp.mockResolvedValue({
      data: { user: mockUser, session: mockSession },
      error: null,
    });
    await register({
      email: mockUser.email,
      password: 'Password123!',
      username: 'pilot1',
    });
    expect(authMock.signUp).toHaveBeenCalledWith(
      expect.objectContaining({
        options: { data: { username: 'pilot1' } },
      }),
    );

    authMock.signInWithPassword.mockResolvedValue({
      data: { user: {}, session: null },
      error: null,
    });
    expect(await login({ email: mockUser.email, password: 'Password123!' })).toEqual({
      user: { id: '', email: '', metadata: {} },
      session: null,
    });
  });

  it('logout removes the stored session, then tells Supabase', async () => {
    localStorage.setItem('sb-project-auth-token', 'x');
    authMock.signOut.mockImplementation(async () => {
      expect(localStorage.getItem('sb-project-auth-token')).toBeNull();
      return { error: null };
    });
    await logout();
    expect(authMock.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('signs in from the session that Supabase read from the URL', async () => {
    authMock.getSession.mockResolvedValueOnce({ data: { session: mockSession } });
    expect(await signInFromUrl()).toBe(mockSession);
    authMock.getSession.mockResolvedValueOnce({ data: { session: null } });
    await expect(signInFromUrl()).rejects.toThrow('Invalid callback URL');
  });

  it('sends the verification email again, and reports Supabase errors', async () => {
    authMock.resend.mockResolvedValueOnce({ data: {}, error: null });
    await resendVerificationEmail(mockUser.email);
    expect(authMock.resend).toHaveBeenCalledWith({
      type: 'signup',
      email: mockUser.email,
    });
    authMock.resend.mockResolvedValueOnce({
      data: {},
      error: { message: 'wait 60 s' },
    });
    await expect(resendVerificationEmail(mockUser.email)).rejects.toThrow('wait 60 s');
  });

  it('requestPasswordReset succeeds', async () => {
    authMock.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });

    await expect(requestPasswordReset(mockUser.email)).resolves.toEqual({
      message: 'Password reset email sent',
    });
  });

  it('requestPasswordReset surfaces Supabase errors (F31 failure)', async () => {
    authMock.resetPasswordForEmail.mockResolvedValue({
      data: {},
      error: { message: 'rate limited' },
    });
    await expect(requestPasswordReset(mockUser.email)).rejects.toThrow('rate limited');
  });

  it('login rejects when Supabase returns an error message (F31 failure)', async () => {
    authMock.signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { message: 'Invalid login credentials' },
    });
    await expect(login({ email: mockUser.email, password: 'wrong' })).rejects.toThrow(
      'Invalid login credentials',
    );
  });
});
