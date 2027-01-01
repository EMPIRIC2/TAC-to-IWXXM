import { useEffect, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Loader2, XCircle } from 'lucide-react';
import { Card } from '../ui/card';
import { confirmEmail, signInFromUrl, type AuthResponse } from '@/utils/authService';

interface AuthCallbackProps {
  /** The link gave a session: open Convert, or the new-password form. */
  onSignedIn: (token: string, view: 'converter' | 'reset') => void;
  /** The link is confirmed but gave no session. */
  onBackToLogin: () => void;
}

/**
 * Open the email link in the URL.
 *
 * Supports:
 * - Supabase token_hash query links (`/auth/confirm?token_hash=…&type=email`)
 * - Legacy hash fragment callbacks (`/auth/callback#access_token=…`)
 *
 * @returns Link type and the session it gave, or null
 * @throws Error with a sentence for the page when the link does not work
 */
async function openEmailLink(): Promise<{
  type: string;
  session: AuthResponse['session'];
}> {
  const query = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.slice(1));
  const type = query.get('type') || hash.get('type') || 'email';
  const tokenHash = query.get('token_hash');
  if (tokenHash) {
    return {
      type,
      session: (await confirmEmail({ token_hash: tokenHash, type })).session,
    };
  }
  if (hash.get('access_token')) {
    return { type, session: await signInFromUrl() };
  }
  throw new Error('Invalid callback URL. Please try again.');
}

const goHome = () => {
  window.location.href = '/';
};

/**
 * Icon, title and text in the middle of the page.
 */
function LinkStatus(props: {
  icon: ReactNode;
  title: string;
  message: string;
  children?: ReactNode;
}) {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4 py-8 transition-colors">
      <Card className="w-full max-w-md p-8 bg-card border-border">
        <div className="text-center">
          {props.icon}
          <h2 className="text-lg font-semibold text-foreground mb-2 uppercase tracking-tight">
            {props.title}
          </h2>
          <p className="text-sm text-muted-foreground mb-4 font-mono">
            {props.message}
          </p>
          {props.children}
        </div>
      </Card>
    </div>
  );
}

/**
 * Page behind the links in Supabase emails.
 * @example
 * const _ = true;
 */
export function AuthCallback({ onSignedIn, onBackToLogin }: AuthCallbackProps) {
  // Opened once: a link works one time only.
  const [link] = useState(openEmailLink);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    link.then(
      ({ type, session }) => {
        if (!live) {
          return;
        }
        if (type !== 'recovery') {
          toast.success('Email verified successfully!');
        }
        if (session) {
          onSignedIn(session.access_token, type === 'recovery' ? 'reset' : 'converter');
        } else {
          onBackToLogin();
        }
      },
      (error: unknown) => {
        if (!live) {
          return;
        }
        console.error('Callback error:', error);
        setFailure((error as Error).message);
        toast.error('Authentication failed');
        timer = setTimeout(goHome, 2000);
      },
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [link, onSignedIn, onBackToLogin]);

  if (failure === null) {
    return (
      <LinkStatus
        icon={<Loader2 className="w-12 h-12 mx-auto mb-4 text-primary animate-spin" />}
        title="Processing"
        message="Processing your request..."
      />
    );
  }
  return (
    <LinkStatus
      icon={<XCircle className="w-12 h-12 mx-auto mb-4 text-destructive" />}
      title="Error"
      message={failure}
    >
      <button
        type="button"
        onClick={goHome}
        className="text-xs text-primary hover:text-primary/80 font-medium focus:outline-none focus:underline uppercase tracking-wide"
      >
        Return to Login
      </button>
    </LinkStatus>
  );
}
