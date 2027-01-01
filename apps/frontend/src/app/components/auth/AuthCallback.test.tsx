import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { AuthCallback } from './AuthCallback';

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
const auth = vi.hoisted(() => ({ confirmEmail: vi.fn(), signInFromUrl: vi.fn() }));
vi.mock('sonner', () => ({ toast }));
vi.mock('@/utils/authService', () => auth);

const session = { access_token: 'at', refresh_token: 'rt', expires_at: 99 };

describe('AuthCallback', () => {
  const originalLocation = window.location;
  const onSignedIn = vi.fn();
  const onBackToLogin = vi.fn();

  /** Open the page at a link; `href` is a plain field, so a redirect is visible. */
  const open = (link: { search?: string; hash?: string }) => {
    Object.defineProperty(window, 'location', {
      writable: true,
      value: { href: 'link', search: '', hash: '', ...link },
    });
    return render(
      <AuthCallback onSignedIn={onSignedIn} onBackToLogin={onBackToLogin} />,
    );
  };

  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(window, 'location', {
      writable: true,
      value: originalLocation,
    });
  });

  it.each([
    ['?token_hash=h1&type=signup', 'signup', 'converter'],
    ['?token_hash=h1', 'email', 'converter'],
    ['?token_hash=h1&type=recovery', 'recovery', 'reset'],
  ])('%s signs in and opens the right page', async (search, type, view) => {
    auth.confirmEmail.mockResolvedValue({ session });
    open({ search });
    expect(screen.getByRole('heading', { name: 'Processing' })).toBeInTheDocument();
    await waitFor(() => expect(onSignedIn).toHaveBeenCalledWith('at', view));
    expect(auth.confirmEmail).toHaveBeenCalledWith({ token_hash: 'h1', type });
    expect(toast.success).toHaveBeenCalledTimes(type === 'recovery' ? 0 : 1);
  });

  it.each([
    ['#access_token=abc&type=signup', 'converter'],
    ['#access_token=abc&type=recovery', 'reset'],
  ])('%s signs in from the URL fragment', async (hash, view) => {
    auth.signInFromUrl.mockResolvedValue(session);
    open({ hash });
    await waitFor(() => expect(onSignedIn).toHaveBeenCalledWith('at', view));
  });

  it('asks for a sign-in when the link gives no session', async () => {
    auth.confirmEmail.mockResolvedValue({ session: null });
    open({ search: '?token_hash=h1&type=email_change' });
    await waitFor(() => expect(onBackToLogin).toHaveBeenCalled());
    expect(onSignedIn).not.toHaveBeenCalled();
  });

  it('uses a one-time link once when the page renders again', async () => {
    auth.confirmEmail.mockResolvedValue({ session });
    const { rerender } = open({ search: '?token_hash=h1' });
    const latest = vi.fn();
    rerender(<AuthCallback onSignedIn={latest} onBackToLogin={onBackToLogin} />);
    await waitFor(() => expect(latest).toHaveBeenCalledTimes(1));
    expect(auth.confirmEmail).toHaveBeenCalledTimes(1);
    expect(onSignedIn).not.toHaveBeenCalled();
  });

  it('shows why a link failed, then goes home', async () => {
    vi.useFakeTimers();
    auth.confirmEmail.mockRejectedValue(new Error('Email link has expired'));
    const { rerender } = open({ search: '?token_hash=old' });
    rerender(<AuthCallback onSignedIn={vi.fn()} onBackToLogin={onBackToLogin} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1999);
    });
    expect(screen.getByRole('heading', { name: 'Error' })).toBeInTheDocument();
    expect(screen.getByText('Email link has expired')).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(window.location.href).toBe('link');
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(window.location.href).toBe('/');
  });

  it('reports a link without a token and goes home from the button', async () => {
    open({ hash: '#type=signup' });
    expect(
      await screen.findByText('Invalid callback URL. Please try again.'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Return to Login' }));
    expect(window.location.href).toBe('/');
  });
});
