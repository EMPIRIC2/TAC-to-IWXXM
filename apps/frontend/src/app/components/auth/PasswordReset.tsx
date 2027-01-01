import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';

import { PasswordForm } from '../PasswordForm';
import { Button } from '../ui/button';
import { AuthField, AuthFrame } from './AuthFrame';
import { requestPasswordReset } from '@/utils/authService';

interface PasswordResetProps {
  /** A recovery link signs the operator in, so they can set a new password. */
  signedIn: boolean;
  onBackToLogin: () => void;
  /** The password is changed, or the operator keeps the old one. */
  onLeave: () => void;
}

/**
 * Form that asks for a password reset email.
 */
function ResetRequestForm() {
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);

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

  return (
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
  );
}

/**
 * Password reset: request the email, or set the new password after its link.
 * @example
 * const _ = true;
 */
export function PasswordReset(props: PasswordResetProps) {
  return (
    <AuthFrame
      testId="reset-view"
      title="Reset password"
      sub={
        props.signedIn
          ? 'Choose a new password.'
          : 'We send a link to set a new password.'
      }
      formLabel="Reset password"
    >
      {props.signedIn ? (
        <PasswordForm
          onDone={() => {
            toast.success('Password changed. You are signed in.');
            props.onLeave();
          }}
          onCancel={props.onLeave}
        />
      ) : (
        <>
          <ResetRequestForm />
          <p className="pg-m0">
            <a
              href="/login"
              aria-label="Back to login"
              onClick={(event) => {
                event.preventDefault();
                props.onBackToLogin();
              }}
            >
              Back to sign in
            </a>
          </p>
        </>
      )}
    </AuthFrame>
  );
}
