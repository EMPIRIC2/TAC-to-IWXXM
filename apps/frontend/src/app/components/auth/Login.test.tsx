/**
 * Sign in, Create account and Reset password in the redesigned frame:
 * validation, success, failure, keep me signed in, organisation sign-in off.
 * [Corpus: fr FR-098] [Corpus: tests TC-UIR3-SIGNIN]
 */
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { SESSION_ONLY_KEY } from '@/utils/keepSignedIn';
import { Login } from './Login';
import { PasswordReset } from './PasswordReset';
import { Register } from './Register';

const auth = vi.hoisted(() => ({
  login: vi.fn(),
  register: vi.fn(),
  requestPasswordReset: vi.fn(),
  confirmPasswordReset: vi.fn(),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('@/utils/authService', () => auth);
vi.mock('sonner', () => ({ toast }));

describe('Login', () => {
  const props = {
    onLogin: vi.fn(),
    onSwitchToRegister: vi.fn(),
    onForgotPassword: vi.fn(),
    onOpenPrivacy: vi.fn(),
  };
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('shows the design: heading, fields, keep signed in, links, organisation off, side panels', async () => {
    const user = userEvent.setup();
    render(<Login {...props} />);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Sign in' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Optional. You can convert, validate and download without an account.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('autocomplete', 'username');
    expect(screen.getByLabelText('Password')).toHaveAttribute('type', 'password');
    expect(screen.getByTestId('login-keep')).toBeChecked();
    expect(screen.getByTestId('login-organisation')).toBeDisabled();
    expect(
      screen.getByText(/Not available yet\. \[Confirm which sign-in providers/),
    ).toBeInTheDocument();
    expect(screen.getByTestId('auth-account-adds')).toHaveTextContent(
      'What an account adds',
    );
    expect(screen.getByText('Without an account')).toBeInTheDocument();
    await user.click(screen.getByTestId('login-forgot'));
    await user.click(screen.getByTestId('login-create'));
    await user.click(screen.getByRole('link', { name: 'Privacy' }));
    expect(props.onForgotPassword).toHaveBeenCalled();
    expect(props.onSwitchToRegister).toHaveBeenCalled();
    expect(props.onOpenPrivacy).toHaveBeenCalled();
  });

  it('validates empty, bad email and short password', async () => {
    const user = userEvent.setup();
    render(<Login {...props} />);
    await user.click(screen.getByRole('button', { name: 'Sign in to account' }));
    expect(await screen.findByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    await user.type(screen.getByLabelText('Email'), 'nope');
    await user.type(screen.getByLabelText('Password'), '123');
    await user.click(screen.getByRole('button', { name: 'Sign in to account' }));
    expect(
      await screen.findByText('Please enter a valid email address'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Password must be at least 6 characters'),
    ).toBeInTheDocument();
    expect(auth.login).not.toHaveBeenCalled();
  });

  it('signs in, keeps the session when asked, and greets by name', async () => {
    const user = userEvent.setup();
    auth.login.mockResolvedValue({
      user: { email: 'a@b.co', metadata: { name: 'Ana', role: 'admin' } },
      session: { access_token: 't' },
    });
    render(<Login {...props} />);
    await user.type(screen.getByLabelText('Email'), 'a@b.co');
    await user.type(screen.getByLabelText('Password'), 'secret1');
    await user.click(screen.getByRole('button', { name: 'Sign in to account' }));
    await waitFor(() =>
      expect(props.onLogin).toHaveBeenCalledWith('a@b.co', false, 't', true),
    );
    expect(toast.success).toHaveBeenCalledWith('Welcome back, Ana!');
    expect(localStorage.getItem(SESSION_ONLY_KEY)).toBeNull();
  });

  it('remembers a session-only sign-in and greets by email', async () => {
    const user = userEvent.setup();
    auth.login.mockResolvedValue({
      user: { email: 'a@b.co', metadata: {} },
      session: { access_token: 't' },
    });
    render(<Login {...props} />);
    await user.click(screen.getByTestId('login-keep'));
    await user.type(screen.getByLabelText('Email'), 'a@b.co');
    await user.type(screen.getByLabelText('Password'), 'secret1');
    await user.click(screen.getByRole('button', { name: 'Sign in to account' }));
    await waitFor(() =>
      expect(props.onLogin).toHaveBeenCalledWith('a@b.co', false, 't', false),
    );
    expect(localStorage.getItem(SESSION_ONLY_KEY)).toBe('1');
    expect(toast.success).toHaveBeenCalledWith('Welcome back, a@b.co!');
  });

  it.each([
    [
      'an Auth error',
      () => auth.login.mockRejectedValue(new Error('Invalid login credentials')),
      'Invalid login credentials',
    ],
    [
      'no session',
      () => auth.login.mockResolvedValue({ user: { email: 'a@b.co' }, session: null }),
      'Sign-in failed. Try again.',
    ],
    [
      'a non-error throw',
      () => auth.login.mockRejectedValue('x'),
      'Sign-in failed. Try again.',
    ],
  ])('shows %s inline and stays on Sign in', async (_name, arrange, text) => {
    const user = userEvent.setup();
    arrange();
    render(<Login {...props} />);
    await user.type(screen.getByLabelText('Email'), 'a@b.co');
    await user.type(screen.getByLabelText('Password'), 'secret1');
    await user.click(screen.getByRole('button', { name: 'Sign in to account' }));
    expect(await screen.findByTestId('login-error')).toHaveTextContent(text);
    expect(props.onLogin).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Sign in to account' })).toBeEnabled();
  });

  it('renders without a Privacy handler', async () => {
    const user = userEvent.setup();
    render(
      <Login
        onLogin={vi.fn()}
        onSwitchToRegister={vi.fn()}
        onForgotPassword={vi.fn()}
      />,
    );
    await user.click(screen.getByRole('link', { name: 'Privacy' }));
    expect(screen.getByTestId('login-view')).toBeInTheDocument();
  });
});

describe('Register', () => {
  const props = { onRegister: vi.fn(), onSwitchToLogin: vi.fn() };
  beforeEach(() => vi.clearAllMocks());

  const fill = async (
    user: ReturnType<typeof userEvent.setup>,
    password = 'secret1',
    confirm = 'secret1',
  ) => {
    await user.type(screen.getByLabelText('Email'), 'a@b.co');
    await user.type(screen.getByLabelText('Password'), password);
    await user.type(screen.getByLabelText('Type the password again'), confirm);
    await user.click(screen.getByLabelText('Accept terms and conditions'));
  };

  it('validates and blocks without the terms', async () => {
    const user = userEvent.setup();
    render(<Register {...props} />);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Create account' }),
    ).toBeInTheDocument();
    await user.click(screen.getByLabelText('Accept terms and conditions'));
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Please confirm your password')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Email'), 'bad');
    await user.type(screen.getByLabelText('Password'), 'secret1');
    await user.type(screen.getByLabelText('Type the password again'), 'other12');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('Passwords do not match')).toBeInTheDocument();
    expect(screen.getByText('Please enter a valid email address')).toBeInTheDocument();
  });

  it('creates the account and reports failures', async () => {
    const user = userEvent.setup();
    auth.register.mockResolvedValueOnce({ user: { email: 'a@b.co' } });
    render(<Register {...props} />);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    await waitFor(() => expect(props.onRegister).toHaveBeenCalledWith('a@b.co'));
    cleanup();
    render(<Register {...props} />);
    await fill(user);
    auth.register.mockResolvedValueOnce({ user: null });
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be created');
    auth.register.mockRejectedValueOnce(new Error('User already registered'));
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('User already registered')).toBeInTheDocument();
    auth.register.mockRejectedValueOnce('x');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    await waitFor(() =>
      expect(
        within(screen.getByTestId('register-view')).getByRole('alert'),
      ).toHaveTextContent('could not be created'),
    );
    await user.click(screen.getByRole('link', { name: 'Go to login page' }));
    expect(props.onSwitchToLogin).toHaveBeenCalled();
  });
});

describe('PasswordReset', () => {
  beforeEach(() => vi.clearAllMocks());

  it('sends a reset email, and reports failures', async () => {
    const user = userEvent.setup();
    const back = vi.fn();
    auth.requestPasswordReset.mockResolvedValueOnce({ message: 'ok' });
    render(<PasswordReset onBackToLogin={back} />);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Reset password' }),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText('Email'), 'a@b.co');
    await user.click(screen.getByRole('button', { name: 'Send reset email' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    auth.requestPasswordReset.mockRejectedValueOnce(new Error('rate limited'));
    await user.type(screen.getByLabelText('Email'), 'a@b.co');
    await user.click(screen.getByRole('button', { name: 'Send reset email' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('rate limited'));
    await user.click(screen.getByRole('link', { name: 'Back to login' }));
    expect(back).toHaveBeenCalled();
  });

  it('sets a new password with a token', async () => {
    const user = userEvent.setup();
    auth.confirmPasswordReset.mockResolvedValueOnce({ message: 'ok' });
    render(<PasswordReset onBackToLogin={vi.fn()} resetToken="tok" />);
    await user.type(screen.getByLabelText('New password'), 'secret1');
    await user.type(screen.getByLabelText('Type the new password again'), 'secret2');
    await user.click(screen.getByRole('button', { name: 'Update password' }));
    expect(toast.error).toHaveBeenCalledWith('Passwords do not match');
    await user.clear(screen.getByLabelText('Type the new password again'));
    await user.type(screen.getByLabelText('Type the new password again'), 'secret1');
    await user.click(screen.getByRole('button', { name: 'Update password' }));
    await waitFor(() =>
      expect(auth.confirmPasswordReset).toHaveBeenCalledWith('tok', 'secret1'),
    );
  });
});
