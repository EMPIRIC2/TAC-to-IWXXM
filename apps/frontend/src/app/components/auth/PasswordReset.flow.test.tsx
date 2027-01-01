import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { PasswordReset } from './PasswordReset';

const mockRequestPasswordReset = vi.hoisted(() => vi.fn());
const mockChangePassword = vi.hoisted(() => vi.fn());
const mockToast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
}));

vi.mock('@/utils/authService', () => ({
  requestPasswordReset: mockRequestPasswordReset,
}));

vi.mock('@/utils/accountApi', async (original) => ({
  ...(await original<typeof import('@/utils/accountApi')>()),
  changePassword: mockChangePassword,
}));

vi.mock('sonner', () => ({
  toast: mockToast,
}));

describe('PasswordReset', () => {
  const props = { signedIn: false, onBackToLogin: vi.fn(), onLeave: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders request step by default', () => {
    render(<PasswordReset {...props} />);

    expect(screen.getByRole('heading', { name: 'Reset password' })).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /send reset email/i }),
    ).toBeInTheDocument();
  });

  it('shows email-required error when request form is submitted empty', async () => {
    render(<PasswordReset {...props} />);

    fireEvent.submit(
      screen
        .getByRole('button', { name: /send reset email/i })
        .closest('form') as HTMLFormElement,
    );

    await waitFor(() => {
      expect(mockToast.error).toHaveBeenCalledWith('Please enter your email address');
    });
  });

  it('requests reset email successfully', async () => {
    const user = userEvent.setup();
    mockRequestPasswordReset.mockResolvedValueOnce(undefined);

    render(<PasswordReset {...props} />);

    await user.type(screen.getByLabelText('Email'), 'pilot@example.com');
    await user.click(screen.getByRole('button', { name: /send reset email/i }));

    await waitFor(() => {
      expect(mockRequestPasswordReset).toHaveBeenCalledWith('pilot@example.com');
      expect(mockToast.success).toHaveBeenCalledWith(
        'Password reset email sent! Check your inbox.',
      );
    });
  });

  it('shows service error when reset email request fails', async () => {
    const user = userEvent.setup();
    mockRequestPasswordReset.mockRejectedValueOnce(new Error('Reset unavailable'));

    render(<PasswordReset {...props} />);

    await user.type(screen.getByLabelText('Email'), 'pilot@example.com');
    await user.click(screen.getByRole('button', { name: /send reset email/i }));

    await waitFor(() => {
      expect(mockToast.error).toHaveBeenCalledWith('Reset unavailable');
    });
  });

  it('calls onBackToLogin from back button', async () => {
    const user = userEvent.setup();
    const onBackToLogin = vi.fn();

    render(<PasswordReset {...props} onBackToLogin={onBackToLogin} />);

    await user.click(screen.getByRole('link', { name: /back to login/i }));
    expect(onBackToLogin).toHaveBeenCalledTimes(1);
  });

  it('shows generic request errors for non-Error rejections', async () => {
    const user = userEvent.setup();
    mockRequestPasswordReset.mockRejectedValueOnce('offline');

    render(<PasswordReset {...props} />);

    await user.type(screen.getByLabelText('Email'), 'pilot@example.com');
    await user.click(screen.getByRole('button', { name: /send reset email/i }));

    await waitFor(() => {
      expect(mockToast.error).toHaveBeenCalledWith(
        'Failed to send password reset email',
      );
    });
  });

  it('sets the new password after a recovery link', async () => {
    const user = userEvent.setup();
    const onLeave = vi.fn();
    mockChangePassword.mockRejectedValueOnce(new Error('Use another password'));
    render(<PasswordReset {...props} signedIn onLeave={onLeave} />);
    const save = screen.getByRole('button', { name: 'Save password' });

    await user.type(screen.getByLabelText('New password'), 'secret123');
    await user.type(screen.getByLabelText('Type the new password again'), 'secret12');
    await user.click(save);
    expect(screen.getByRole('alert')).toHaveTextContent('are not the same');
    await user.type(screen.getByLabelText('Type the new password again'), '3');
    await user.click(save);
    expect(await screen.findByText('Use another password')).toBeInTheDocument();
    expect(onLeave).not.toHaveBeenCalled();

    await user.click(save);
    await waitFor(() => expect(onLeave).toHaveBeenCalledTimes(1));
    expect(mockChangePassword).toHaveBeenLastCalledWith('secret123');
    expect(mockToast.success).toHaveBeenCalledWith(
      'Password changed. You are signed in.',
    );
  });

  it('keeps the old password on Cancel', async () => {
    const user = userEvent.setup();
    const onLeave = vi.fn();
    render(<PasswordReset {...props} signedIn onLeave={onLeave} />);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(mockChangePassword).not.toHaveBeenCalled();
  });
});
