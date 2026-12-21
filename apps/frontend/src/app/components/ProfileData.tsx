/**
 * Profile "Your data": export history and settings, clear this browser,
 * and (signed in) delete the account. Clear and delete ask first.
 * [Corpus: fr FR-098] [Corpus: tech-spec TR-18]
 */

import { Database } from 'lucide-react';
import { useState } from 'react';

import { deleteAccount } from '@/utils/accountApi';
import { getClientId } from '@/utils/consent';
import { downloadJson } from '@/utils/downloadJson';
import { buildDataExport, clearLocalData } from '@/utils/localData';
import { PROFILE_COPY } from '@/utils/profilePageCopy';
import { ConfirmDialog } from './page/ConfirmDialog';
import { AccordionPanel } from './page/PageParts';
import { RowIcon, type FormStatus } from './ProfileAccount';
import { Button } from './ui/button';

/**
 * Props for {@link DataSection}.
 * @example
 * const _ = true;
 */
export interface DataSectionProps {
  open: boolean;
  onToggle: () => void;
  /** Bearer token when signed in. */
  accessToken?: string;
  /** Called after the account is deleted. */
  onAccountDeleted: () => void;
  /** Reload after local data is cleared (defaults to a page reload). */
  onCleared?: () => void;
}

/**
 * Your data section.
 *
 * @param props - See {@link DataSectionProps}
 * @example
 * const _ = true;
 */
export function DataSection(props: DataSectionProps) {
  const [ask, setAsk] = useState<'clear' | 'delete' | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<FormStatus>(null);

  const runExport = async () => {
    setBusy(true);
    try {
      downloadJson(
        'tac-to-iwxxm-export.json',
        await buildDataExport(props.accessToken),
      );
      setStatus({ tone: 'ok', text: 'Your history and settings were downloaded.' });
    } catch {
      setStatus({
        tone: 'error',
        text: 'The export could not be made. Try again in a moment.',
      });
    } finally {
      setBusy(false);
    }
  };

  const runClear = async () => {
    setBusy(true);
    await clearLocalData();
    setBusy(false);
    setAsk(null);
    (props.onCleared ?? (() => window.location.reload()))();
  };

  const runDelete = async () => {
    setBusy(true);
    try {
      await deleteAccount(props.accessToken as string, getClientId());
      setAsk(null);
      props.onAccountDeleted();
    } catch (error) {
      setAsk(null);
      setStatus({ tone: 'error', text: (error as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AccordionPanel
      testId="profile-data"
      headClass="pg-plink"
      lead={
        <RowIcon>
          <Database size={18} aria-hidden="true" />
        </RowIcon>
      }
      label={PROFILE_COPY.dataLabel}
      answer={PROFILE_COPY.dataAnswer}
      open={props.open}
      onToggle={props.onToggle}
    >
      <div className="pg-pb">
        <div className="pg-row-split">
          <span>{PROFILE_COPY.exportRow}</span>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            data-testid="profile-export"
            onClick={() => void runExport()}
          >
            {PROFILE_COPY.export}
          </Button>
        </div>
        <div className="pg-row-split">
          <span>{PROFILE_COPY.clearRow}</span>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            aria-haspopup="dialog"
            data-testid="profile-clear"
            onClick={() => setAsk('clear')}
          >
            {PROFILE_COPY.clear}
          </Button>
        </div>
        <div className="pg-row-split">
          <span>
            <span style={{ display: 'block' }}>{PROFILE_COPY.deleteRow}</span>
            <span className="pg-hint">
              {props.accessToken
                ? PROFILE_COPY.deleteHint
                : PROFILE_COPY.deleteSignedOut}
            </span>
          </span>
          <Button
            type="button"
            variant="outline"
            className="pg-btn-danger"
            disabled={busy || !props.accessToken}
            aria-haspopup="dialog"
            data-testid="profile-delete-account"
            onClick={() => setAsk('delete')}
          >
            {PROFILE_COPY.deleteAccount}
          </Button>
        </div>
        {status ? (
          <p
            className="pg-status"
            data-tone={status.tone}
            role={status.tone === 'error' ? 'alert' : 'status'}
            data-testid="profile-data-status"
          >
            {status.text}
          </p>
        ) : null}
      </div>
      <ConfirmDialog
        testId="profile-clear-dialog"
        open={ask === 'clear'}
        onOpenChange={() => setAsk(null)}
        busy={busy}
        title={PROFILE_COPY.clearTitle}
        body={PROFILE_COPY.clearBody}
        confirmLabel={PROFILE_COPY.clear}
        onConfirm={() => void runClear()}
      />
      <ConfirmDialog
        testId="profile-delete-dialog"
        open={ask === 'delete'}
        onOpenChange={() => setAsk(null)}
        busy={busy}
        title={PROFILE_COPY.deleteTitle}
        body={PROFILE_COPY.deleteBody}
        confirmLabel={PROFILE_COPY.deleteAccount}
        onConfirm={() => void runDelete()}
      />
    </AccordionPanel>
  );
}
