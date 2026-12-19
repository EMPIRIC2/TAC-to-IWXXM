import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';

import { Button } from '../ui/button';
import { AuthField, AuthFrame } from './AuthFrame';
import { requestPasswordReset, confirmPasswordReset } from '@/utils/authService';

interface PasswordResetProps {
  onBackToLogin: () => void;
  resetToken?: string; // Token from URL callback
}

/**
 * Password reset flow — request email or set a new password from a token.
 * @example
 * const _ = true;
 */
export function PasswordReset({ onBackToLogin, resetToken }: PasswordResetProps) {
  const [step, _setStep] = useState<'request' | 'reset'>(
    !resetToken ? 'request' : 'reset',
  );
  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Step 1: Request password reset email
  const handleResetRequest = async (e: FormEvent) => {
    e.preventDefault();

    if (!email) {
      toast.error('Please enter your email address');
      return;
    }

    setIsLoading(true);

    try {
      await requestPasswordReset(email);
      toast.success('Password reset email sent! Check your inbox.');
      setEmail('');
    } catch (error) {
      console.error('Password reset error:', error);
      const errorMessage =
        error instanceof Error ? error.message : 'Failed to send password reset email';
      toast.error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  // Step 2: Update password (called after user clicks reset link)
  const handlePasswordUpdate = async (e: FormEvent) => {
    e.preventDefault();

    if (!newPassword) {
      toast.error('Please enter a new password');
      return;
    }

    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }

    if (newPassword.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }

    if (!resetToken) {
      toast.error('Reset token not found');
      return;
    }

    setIsLoading(true);

    try {
      await confirmPasswordReset(resetToken, newPassword);
      toast.success('✓ Password updated successfully! Redirecting to login...');
      setTimeout(() => {
        onBackToLogin();
      }, 2000);
    } catch (error) {
      console.error('Password update error:', error);
      const errorMessage =
        error instanceof Error ? error.message : 'Failed to update password';
      toast.error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthFrame
      testId="reset-view"
      title="Reset password"
      sub={
        step === 'request'
          ? 'We send a link to set a new password.'
          : 'Choose a new password.'
      }
      formLabel="Reset password"
    >
      {step === 'request' ? (
        <form onSubmit={(event) => void handleResetRequest(event)}>
          <AuthField
            id="email"
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="name@met-office.example"
            value={email}
            required
            onChange={(event) => setEmail(event.target.value)}
          />
          <Button
            type="submit"
            className="pg-btn-48"
            disabled={isLoading}
            aria-label={isLoading ? 'Sending reset email' : 'Send reset email'}
          >
            {isLoading ? 'Sending…' : 'Send reset email'}
          </Button>
        </form>
      ) : (
        <form onSubmit={(event) => void handlePasswordUpdate(event)}>
          <AuthField
            id="newPassword"
            label="New password"
            type="password"
            autoComplete="new-password"
            value={newPassword}
            required
            onChange={(event) => setNewPassword(event.target.value)}
          />
          <AuthField
            id="confirmPassword"
            label="Type the new password again"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            required
            onChange={(event) => setConfirmPassword(event.target.value)}
          />
          <Button
            type="submit"
            className="pg-btn-48"
            disabled={isLoading}
            aria-label={isLoading ? 'Updating password' : 'Update password'}
          >
            {isLoading ? 'Updating…' : 'Update password'}
          </Button>
        </form>
      )}
      <p className="pg-m0">
        <a
          href="/login"
          aria-label="Back to login"
          onClick={(event) => {
            event.preventDefault();
            onBackToLogin();
          }}
        >
          Back to sign in
        </a>
      </p>
    </AuthFrame>
  );
}
