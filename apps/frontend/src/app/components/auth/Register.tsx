/**
 * Create account, in the Sign in page frame (not drawn in the design;
 * restyled to match Sign in). [Corpus: fr FR-098 F31] [Corpus: ui-style §Sign in]
 */

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';

import { register as registerUser } from '@/utils/authService';
import { Button } from '../ui/button';
import { AccountAddsPanel, AuthField, AuthFrame } from './AuthFrame';

interface RegisterFormData {
  email: string;
  password: string;
  confirmPassword: string;
}

interface RegisterProps {
  onRegister: (email: string) => void;
  onSwitchToLogin: () => void;
}

/**
 * New account registration form.
 * @example
 * const _ = true;
 */
export function Register({ onRegister, onSwitchToLogin }: RegisterProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<RegisterFormData>();

  // eslint-disable-next-line react-hooks/incompatible-library
  const password = watch('password');

  const onSubmit = async (data: RegisterFormData) => {
    setIsLoading(true);
    setFailure(null);
    try {
      const response = await registerUser({
        email: data.email,
        password: data.password,
      });
      if (!response.user) {
        setFailure('The account could not be created. Try again.');
        setIsLoading(false);
        return;
      }
      toast.success('Account created. Check your email to verify your account.');
      onRegister(data.email);
    } catch (error) {
      setFailure(
        error instanceof Error
          ? error.message
          : 'The account could not be created. Try again.',
      );
      setIsLoading(false);
    }
  };

  return (
    <AuthFrame
      testId="register-view"
      title="Create account"
      sub="Optional. An account keeps your history and settings across devices."
      formLabel="Create account"
      aside={<AccountAddsPanel />}
    >
      <form onSubmit={(event) => void handleSubmit(onSubmit)(event)}>
        <AuthField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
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
          autoComplete="new-password"
          error={errors.password?.message}
          {...register('password', {
            required: 'Password is required',
            minLength: { value: 6, message: 'Password must be at least 6 characters' },
          })}
        />
        <AuthField
          id="confirmPassword"
          label="Type the password again"
          type="password"
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword', {
            required: 'Please confirm your password',
            validate: (value) => value === password || 'Passwords do not match',
          })}
        />
        <label className="pg-check" style={{ alignItems: 'center' }} htmlFor="terms">
          <input
            type="checkbox"
            id="terms"
            required
            aria-label="Accept terms and conditions"
          />
          I agree to the Terms of Service
        </label>
        {failure ? (
          <p className="pg-status" data-tone="error" role="alert">
            {failure}
          </p>
        ) : null}
        <Button
          type="submit"
          className="pg-btn-48"
          disabled={isLoading}
          aria-label={isLoading ? 'Creating account, please wait' : 'Create account'}
        >
          {isLoading ? 'Creating account…' : 'Create account'}
        </Button>
      </form>
      <p className="pg-m0">
        Already have an account?{' '}
        <a
          href="/login"
          aria-label="Go to login page"
          onClick={(event) => {
            event.preventDefault();
            onSwitchToLogin();
          }}
        >
          Sign in
        </a>
      </p>
    </AuthFrame>
  );
}
