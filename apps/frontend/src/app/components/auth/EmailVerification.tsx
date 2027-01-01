import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { resendVerificationEmail } from '@/utils/authService';
import { Button } from '../ui/button';
import { AuthFrame } from './AuthFrame';

/** Seconds before the email can be sent again. */
const RESEND_WAIT_S = 60;

interface EmailVerificationProps {
  email: string;
  onBackToLogin: () => void;
}

/** Hide most of the name in an email address. */
function maskEmail(email: string): string {
  const [name, domain] = email.split('@');
  if (!name || !domain) {
    return email;
  }
  return `${name.slice(0, name.length <= 3 ? 1 : 3)}***@${domain}`;
}

/**
 * Page after Create account: wait for the email, send it again, or go to
 * Sign in. Only the link in the email or a sign-in gives a session.
 * @example
 * const _ = true;
 */
export function EmailVerification({ email, onBackToLogin }: EmailVerificationProps) {
  const [wait, setWait] = useState(RESEND_WAIT_S);
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    if (wait === 0) {
      return undefined;
    }
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const resend = async () => {
    setIsSending(true);
    try {
      await resendVerificationEmail(email);
      toast.success('Verification email sent. Check your inbox.');
      setWait(RESEND_WAIT_S);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <AuthFrame
      testId="verify-view"
      title="Verify your email"
      sub={`Sent to ${maskEmail(email)}`}
      formLabel="Verify your email"
    >
      <p className="pg-m0">
        Open the link in the email to verify your address. If the email is not in your
        inbox, look in the spam folder.
      </p>
      <Button type="button" className="pg-btn-48" onClick={onBackToLogin}>
        I&apos;ve verified my email
      </Button>
      <Button
        type="button"
        variant="outline"
        className="pg-btn-48"
        disabled={wait > 0 || isSending}
        onClick={() => void resend()}
      >
        {wait > 0 ? `Resend in ${wait} s` : 'Resend verification email'}
      </Button>
    </AuthFrame>
  );
}
