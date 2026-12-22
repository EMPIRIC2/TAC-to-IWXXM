/**
 * Sign in: email and password, keep me signed in, links to reset and
 * create an account, and "Continue with your organisation" drawn but not
 * available yet. Side panels say what an account adds.
 * [Corpus: fr FR-098 F31] [Corpus: ui-style §Sign in]
 */

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';

import { login } from '@/utils/authService';
import { rememberKeepSignedIn } from '@/utils/keepSignedIn';
import { PRIVACY_NOTICE } from '@/utils/privacyPageCopy';
import { Button } from '../ui/button';
import {
  AccountAddsPanel,
  AuthField,
  AuthFrame,
  WithoutAccountPanel,
} from './AuthFrame';

interface LoginFormData {
  email: string;
  password: string;
}

interface LoginProps {
  onLogin: (
    email: string,
    needsVerification: boolean,
    token?: string,
    adminStatus?: boolean,
  ) => void;
  onSwitchToRegister: () => void;
  onForgotPassword: () => void;
  /** Open the Privacy page. */
  onOpenPrivacy?: () => void;
}

/**
 * Sign-in page.
 * @example
 * const _ = true;
 */
export function Login({
  onLogin,
  onSwitchToRegister,
  onForgotPassword,
  onOpenPrivacy,
}: LoginProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [keep, setKeep] = useState(true);
  const [failure, setFailure] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormData>();

  const onSubmit = async (data: LoginFormData) => {
    setIsLoading(true);
    setFailure(null);
    try {
      const response = await login({ email: data.email, password: data.password });
      if (!response.user || !response.session) {
        setFailure('Sign-in failed. Try again.');
        setIsLoading(false);
        return;
      }
      rememberKeepSignedIn(keep);
      const isAdminUser = response.user.metadata?.role === 'admin';
      toast.success(
        `Welcome back, ${response.user.metadata?.name || response.user.email}!`,
      );
      onLogin(response.user.email, false, response.session.access_token, isAdminUser);
    } catch (error) {
      setFailure(error instanceof Error ? error.message : 'Sign-in failed. Try again.');
      setIsLoading(false);
    }
  };

  const link = (label: string, onClick?: () => void, testId?: string) => (
    <a
      href="#"
      data-testid={testId}
      onClick={(event) => {
        event.preventDefault();
        onClick?.();
      }}
    >
      {label}
    </a>
  );

  return (
    <AuthFrame
      testId="login-view"
      title="Sign in"
      sub="Optional. You can convert, validate and download without an account."
      formLabel="Sign in"
      aside={
        <>
          <AccountAddsPanel />
          <WithoutAccountPanel privacyLink={link('Privacy', onOpenPrivacy)} />
        </>
      }
    >
      <form onSubmit={(event) => void handleSubmit(onSubmit)(event)} noValidate>
        <AuthField
          id="email"
          label="Email"
          type="email"
          autoComplete="username"
          placeholder="name@met-office.example"
          error={errors.email?.message}
          {...register('email', {
            required: 'Email is required',
            pattern: {
              value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
              message: 'Please enter a valid email address',
            },
          })}
        />
        <AuthField
          id="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password', {
            required: 'Password is required',
            minLength: { value: 6, message: 'Password must be at least 6 characters' },
          })}
        />
        <label className="pg-check" style={{ alignItems: 'center' }}>
          <input
            type="checkbox"
            checked={keep}
            data-testid="login-keep"
            onChange={(event) => setKeep(event.target.checked)}
          />
          Keep me signed in on this device
        </label>
        {failure ? (
          <p
            className="pg-status"
            data-tone="error"
            role="alert"
            data-testid="login-error"
          >
            {failure}
          </p>
        ) : null}
        <Button
          type="submit"
          className="pg-btn-48"
          disabled={isLoading}
          aria-label="Sign in to account"
        >
          {isLoading ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
      <p className="pg-m0">
        {link('Forgot password', onForgotPassword, 'login-forgot')} ·{' '}
        {link('Create an account', onSwitchToRegister, 'login-create')}
      </p>
      <div className="pg-auth-rule">
        <Button
          type="button"
          variant="outline"
          className="pg-btn-48"
          style={{ width: '100%' }}
          disabled
          data-testid="login-organisation"
        >
          Continue with your organisation
        </Button>
        <p className="pg-hint" style={{ marginTop: 6 }}>
          {`Not available yet. ${PRIVACY_NOTICE.signInProviders}`.trim()}
        </p>
      </div>
    </AuthFrame>
  );
}
