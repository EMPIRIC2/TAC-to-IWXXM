import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';

import { EmailVerification } from './EmailVerification';

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
const auth = vi.hoisted(() => ({ resendVerificationEmail: vi.fn() }));
vi.mock('sonner', () => ({ toast }));
vi.mock('@/utils/authService', () => auth);

/** Let the wait between two emails pass. */
async function passWait() {
  for (let second = 0; second < 60; second += 1) {
    await act(() => vi.advanceTimersByTimeAsync(1000));
  }
}

const resendButton = () => screen.getByRole('button', { name: /^Resend/ });

describe('EmailVerification', () => {
  const onBackToLogin = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it.each([
    ['pilot@example.com', 'Sent to pil***@example.com'],
    ['ab@example.com', 'Sent to a***@example.com'],
    ['not-an-email', 'Sent to not-an-email'],
  ])('shows %s as "%s"', (email, text) => {
    render(<EmailVerification email={email} onBackToLogin={onBackToLogin} />);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('goes to Sign in, and does nothing else', () => {
    render(<EmailVerification email="a@b.co" onBackToLogin={onBackToLogin} />);
    fireEvent.click(screen.getByRole('button', { name: "I've verified my email" }));
    expect(onBackToLogin).toHaveBeenCalledTimes(1);
  });

  it('sends the email again after the wait, then waits again', async () => {
    render(<EmailVerification email="a@b.co" onBackToLogin={onBackToLogin} />);
    expect(resendButton()).toBeDisabled();
    expect(resendButton()).toHaveTextContent('Resend in 60 s');
    await passWait();
    fireEvent.click(resendButton());
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(auth.resendVerificationEmail).toHaveBeenCalledWith('a@b.co');
    expect(toast.success).toHaveBeenCalledWith(
      'Verification email sent. Check your inbox.',
    );
    expect(resendButton()).toBeDisabled();
  });

  it('shows why the email was not sent, and lets the operator try again', async () => {
    auth.resendVerificationEmail.mockRejectedValue(new Error('Too many requests'));
    render(<EmailVerification email="a@b.co" onBackToLogin={onBackToLogin} />);
    await passWait();
    fireEvent.click(resendButton());
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(toast.error).toHaveBeenCalledWith('Too many requests');
    expect(toast.success).not.toHaveBeenCalled();
    expect(resendButton()).toBeEnabled();
  });
});
