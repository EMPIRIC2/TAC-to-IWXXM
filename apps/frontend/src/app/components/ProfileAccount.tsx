/**
 * Profile sections for a signed-in operator: Your details, and Sign-in and
 * security (change password, this device, other devices not available yet,
 * sign out everywhere). [Corpus: fr FR-098] [Corpus: tech-spec TR-18]
 */

import { Lock, User } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';

import {
  changePassword,
  saveAccountDetails,
  validateDetails,
  validateNewPassword,
  type AccountDetails,
} from '@/utils/accountApi';
import { formatUtcDateTime } from '@/utils/appPreferences';
import { PROFILE_COPY } from '@/utils/profilePageCopy';
import { browserLabel } from '@/utils/usageAnalytics';
import { AccordionPanel } from './page/PageParts';
import { Button } from './ui/button';

/**
 * Status line under a form.
 * @example
 * const _ = true;
 */
export type FormStatus = { tone: 'ok' | 'error'; text: string } | null;

/**
 * Status line.
 */
function StatusLine({ status, testId }: { status: FormStatus; testId: string }) {
  if (!status) {
    return null;
  }
  return (
    <p
      className="pg-status"
      data-tone={status.tone}
      role={status.tone === 'error' ? 'alert' : 'status'}
      data-testid={testId}
    >
      {status.text}
    </p>
  );
}

/**
 * Icon box at the start of a Profile row.
 * @example
 * const _ = true;
 */
export function RowIcon({ children }: { children: ReactNode }) {
  return <span className="pg-ic">{children}</span>;
}

/**
 * Props for {@link DetailsSection}.
 * @example
 * const _ = true;
 */
export interface DetailsSectionProps {
  details: AccountDetails;
  open: boolean;
  onToggle: () => void;
  onSaved: (details: AccountDetails) => void;
}

/**
 * Your details: name, email and organisation with Save details.
 *
 * @param props - See {@link DetailsSectionProps}
 * @example
 * const _ = true;
 */
export function DetailsSection({
  details,
  open,
  onToggle,
  onSaved,
}: DetailsSectionProps) {
  const [form, setForm] = useState({
    name: details.name,
    email: details.email,
    organisation: details.organisation,
  });
  const [status, setStatus] = useState<FormStatus>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const problem = validateDetails(form);
    if (problem) {
      setStatus({ tone: 'error', text: problem });
      return;
    }
    setBusy(true);
    try {
      const result = await saveAccountDetails(form, details.email);
      onSaved({
        ...details,
        name: form.name.trim(),
        organisation: form.organisation.trim(),
      });
      setStatus({
        tone: 'ok',
        text: result.emailConfirmationSent
          ? 'Details saved. Check the new email inbox to confirm the change of email.'
          : 'Details saved.',
      });
    } catch (error) {
      setStatus({ tone: 'error', text: (error as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const field = (
    id: 'name' | 'email' | 'organisation',
    label: string,
    type: string,
  ) => (
    <div>
      <label className="pg-lbl" htmlFor={`profile-${id}`}>
        {label}
      </label>
      <input
        id={`profile-${id}`}
        className="pg-in"
        type={type}
        value={form[id]}
        maxLength={id === 'email' ? 254 : 120}
        autoComplete={
          id === 'email' ? 'email' : id === 'name' ? 'name' : 'organization'
        }
        data-testid={`profile-field-${id}`}
        onChange={(event) => setForm({ ...form, [id]: event.target.value })}
      />
    </div>
  );

  return (
    <AccordionPanel
      testId="profile-details"
      headClass="pg-plink"
      lead={
        <RowIcon>
          <User size={18} aria-hidden="true" />
        </RowIcon>
      }
      label={PROFILE_COPY.detailsLabel}
      answer={PROFILE_COPY.detailsAnswer}
      open={open}
      onToggle={onToggle}
    >
      <form className="pg-pb" onSubmit={(event) => void submit(event)} noValidate>
        <div className="pg-grid3">
          {field('name', PROFILE_COPY.name, 'text')}
          {field('email', PROFILE_COPY.email, 'email')}
          {field('organisation', PROFILE_COPY.organisation, 'text')}
        </div>
        <div
          className="pg-switch-row"
          style={{ gap: 'calc(8 * var(--px)) calc(12 * var(--px))' }}
        >
          <Button type="submit" disabled={busy} data-testid="profile-save-details">
            {PROFILE_COPY.saveDetails}
          </Button>
          <span className="pg-hint">{PROFILE_COPY.detailsHint}</span>
        </div>
        <StatusLine status={status} testId="profile-details-status" />
      </form>
    </AccordionPanel>
  );
}

/**
 * Change-password form shown under the Password row.
 */
function PasswordForm({
  onDone,
  onCancel,
}: {
  onDone: () => void;
  onCancel: () => void;
}) {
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
      setPassword('');
      setConfirm('');
      onDone();
    } catch (error) {
      setStatus({ tone: 'error', text: (error as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="pg-stack"
      style={{ width: '100%' }}
      onSubmit={(event) => void submit(event)}
      noValidate
    >
      <div className="pg-grid3">
        <div>
          <label className="pg-lbl" htmlFor="profile-new-password">
            {PROFILE_COPY.newPassword}
          </label>
          <input
            id="profile-new-password"
            className="pg-in"
            type="password"
            autoComplete="new-password"
            value={password}
            data-testid="profile-new-password"
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>
        <div>
          <label className="pg-lbl" htmlFor="profile-confirm-password">
            {PROFILE_COPY.confirmPassword}
          </label>
          <input
            id="profile-confirm-password"
            className="pg-in"
            type="password"
            autoComplete="new-password"
            value={confirm}
            data-testid="profile-confirm-password"
            onChange={(event) => setConfirm(event.target.value)}
          />
        </div>
      </div>
      <div className="pg-switch-row" style={{ gap: 'calc(8 * var(--px))' }}>
        <Button type="submit" disabled={busy} data-testid="profile-save-password">
          {PROFILE_COPY.savePassword}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="pg-btn-plain"
          onClick={onCancel}
        >
          {PROFILE_COPY.cancel}
        </Button>
      </div>
      <StatusLine status={status} testId="profile-password-status" />
    </form>
  );
}

/**
 * Props for {@link SecuritySection}.
 * @example
 * const _ = true;
 */
export interface SecuritySectionProps {
  details: AccountDetails;
  open: boolean;
  onToggle: () => void;
  showLocalTime: boolean;
  onPasswordChanged: () => void;
  onSignOutEverywhere: () => void;
}

/**
 * Sign-in and security.
 *
 * @param props - See {@link SecuritySectionProps}
 * @example
 * const _ = true;
 */
export function SecuritySection(props: SecuritySectionProps) {
  const [changing, setChanging] = useState(false);
  const [changed, setChanged] = useState(false);
  const { details } = props;
  const lastChanged = details.passwordChangedAt
    ? `Last changed ${formatUtcDateTime(new Date(details.passwordChangedAt), props.showLocalTime)}`
    : 'Not changed in this app yet';
  const signedIn = details.lastSignInAt
    ? `signed in ${formatUtcDateTime(new Date(details.lastSignInAt), props.showLocalTime)}`
    : 'signed in';

  return (
    <AccordionPanel
      testId="profile-security"
      headClass="pg-plink"
      lead={
        <RowIcon>
          <Lock size={18} aria-hidden="true" />
        </RowIcon>
      }
      label={PROFILE_COPY.securityLabel}
      answer={PROFILE_COPY.securityAnswer}
      open={props.open}
      onToggle={props.onToggle}
    >
      <div className="pg-pb">
        <div className="pg-row-split">
          <span>
            <span style={{ display: 'block', fontWeight: 600 }}>
              {PROFILE_COPY.password}
            </span>
            <span className="pg-hint" data-testid="profile-password-changed">
              {changed ? 'Changed just now' : lastChanged}
            </span>
          </span>
          {changing ? null : (
            <Button
              type="button"
              variant="outline"
              data-testid="profile-change-password"
              onClick={() => setChanging(true)}
            >
              {PROFILE_COPY.changePassword}
            </Button>
          )}
          {changing ? (
            <PasswordForm
              onCancel={() => setChanging(false)}
              onDone={() => {
                setChanging(false);
                setChanged(true);
                props.onPasswordChanged();
              }}
            />
          ) : null}
        </div>
        <div className="pg-row-split">
          <span>
            <span style={{ display: 'block', fontWeight: 600 }}>
              {PROFILE_COPY.thisDevice}
            </span>
            <span className="pg-hint">
              {browserLabel(navigator.userAgent) ?? 'This browser'} · {signedIn}
            </span>
          </span>
          <span className="pg-ok">
            <span aria-hidden="true">✓ </span>
            {PROFILE_COPY.current}
          </span>
        </div>
        <div className="pg-row-split" data-testid="profile-other-devices">
          <span>
            <span style={{ display: 'block', fontWeight: 600 }}>
              {PROFILE_COPY.otherDevices}
            </span>
            <span className="pg-hint">{PROFILE_COPY.otherDevicesHint}</span>
          </span>
          <Button type="button" variant="outline" disabled aria-disabled="true">
            {PROFILE_COPY.signOut}
          </Button>
        </div>
        <div className="pg-row-split">
          <span>{PROFILE_COPY.everyDevice}</span>
          <Button
            type="button"
            variant="outline"
            data-testid="profile-sign-out-everywhere"
            onClick={props.onSignOutEverywhere}
          >
            {PROFILE_COPY.signOutEverywhere}
          </Button>
        </div>
      </div>
    </AccordionPanel>
  );
}
