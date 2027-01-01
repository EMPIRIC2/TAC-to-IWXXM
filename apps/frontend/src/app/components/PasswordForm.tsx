/**
 * New-password form, on Profile and after a password recovery link.
 * [Corpus: fr FR-098] [Corpus: tech-spec TR-18]
 */

import { useState, type FormEvent } from 'react';

import { changePassword, validateNewPassword } from '@/utils/accountApi';
import { PROFILE_COPY } from '@/utils/profilePageCopy';
import { AuthField } from './auth/AuthFrame';
import { StatusLine, type FormStatus } from './page/PageParts';
import { Button } from './ui/button';

/**
 * New password, typed twice.
 *
 * @param props.onDone - The password is changed
 * @param props.onCancel - Close the form
 * @example
 * const _ = true;
 */
export function PasswordForm(props: { onDone: () => void; onCancel: () => void }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [status, setStatus] = useState<FormStatus>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const problem = validateNewPassword(password, confirm);
    if (problem) {
      setStatus({ tone: 'error', text: problem });
      return;
    }
    setBusy(true);
    try {
      await changePassword(password);
      props.onDone();
    } catch (error) {
      setStatus({ tone: 'error', text: (error as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const field = { type: 'password', autoComplete: 'new-password' };
  return (
    <form
      className="pg-stack"
      style={{ width: '100%' }}
      onSubmit={(event) => void submit(event)}
      noValidate
    >
      <div className="pg-grid3">
        <AuthField
          {...field}
          id="profile-new-password"
          data-testid="profile-new-password"
          label={PROFILE_COPY.newPassword}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <AuthField
          {...field}
          id="profile-confirm-password"
          data-testid="profile-confirm-password"
          label={PROFILE_COPY.confirmPassword}
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
        />
      </div>
      <div className="pg-switch-row" style={{ gap: 'calc(8 * var(--px))' }}>
        <Button type="submit" disabled={busy} data-testid="profile-save-password">
          {PROFILE_COPY.savePassword}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="pg-btn-plain"
          onClick={props.onCancel}
        >
          {PROFILE_COPY.cancel}
        </Button>
      </div>
      <StatusLine status={status} testId="profile-password-status" />
    </form>
  );
}
