/**
 * Preferences "Your data": export history, clear all local data (asks
 * first), and a link to Privacy settings. [Corpus: fr FR-099]
 */

import { useState } from 'react';

import type { AppView } from '@/utils/appRoutes';
import { downloadJson } from '@/utils/downloadJson';
import { buildDataExport, clearLocalData } from '@/utils/localData';
import { ConfirmDialog } from './page/ConfirmDialog';
import { AccordionPanel } from './page/PageParts';
import { ShellLink } from './ShellLink';
import { Button } from './ui/button';

/**
 * Props for {@link PreferencesDataSection}.
 * @example
 * const _ = true;
 */
export interface PreferencesDataSectionProps {
  open: boolean;
  onToggle: () => void;
  signedIn: boolean;
  accessToken?: string;
  onNavigate: (view: AppView) => void;
  /** After local data is cleared (defaults to a page reload). */
  onCleared?: () => void;
}

/**
 * Your data on Preferences.
 *
 * @param props - See {@link PreferencesDataSectionProps}
 * @example
 * const _ = true;
 */
export function PreferencesDataSection(props: PreferencesDataSectionProps) {
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const exportHistory = async () => {
    setBusy(true);
    try {
      downloadJson(
        'tac-to-iwxxm-export.json',
        await buildDataExport(props.accessToken),
      );
      setNote({ tone: 'ok', text: 'Your history and settings were downloaded.' });
    } catch {
      setNote({
        tone: 'error',
        text: 'The export could not be made. Try again in a moment.',
      });
    } finally {
      setBusy(false);
    }
  };

  const clear = async () => {
    setBusy(true);
    await clearLocalData();
    setBusy(false);
    setAsk(false);
    (props.onCleared ?? (() => window.location.reload()))();
  };

  return (
    <AccordionPanel
      testId="prefs-section-y"
      label="Your data"
      answer={
        props.signedIn
          ? 'Stored in this browser and in your account.'
          : 'Stored in this browser only.'
      }
      open={props.open}
      onToggle={props.onToggle}
    >
      <div className="pg-pbody">
        <p className="pg-secondary pg-m0">
          {props.signedIn
            ? 'Drafts and history are stored in this browser and synced to your account.'
            : 'Drafts and history are stored in this browser.'}
        </p>
        <div className="pg-switch-row" style={{ gap: 8 }}>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            data-testid="prefs-export"
            onClick={() => void exportHistory()}
          >
            Export history
          </Button>
          <Button
            type="button"
            variant="outline"
            className="pg-btn-danger pg-btn-danger--solid-edge"
            aria-haspopup="dialog"
            disabled={busy}
            data-testid="prefs-clear"
            onClick={() => setAsk(true)}
          >
            Clear all local data
          </Button>
        </div>
        {note ? (
          <p
            className="pg-status"
            data-tone={note.tone}
            role={note.tone === 'error' ? 'alert' : 'status'}
          >
            {note.text}
          </p>
        ) : null}
        <ShellLink view="privacy" onNavigate={props.onNavigate}>
          Privacy settings
        </ShellLink>
      </div>
      <ConfirmDialog
        testId="prefs-clear-dialog"
        open={ask}
        onOpenChange={setAsk}
        busy={busy}
        title="Clear all local data?"
        body="This removes history, drafts, preferences and your analytics choice from this browser, and turns analytics off. Your sign-in stays as it is. It cannot be undone."
        confirmLabel="Clear all local data"
        onConfirm={() => void clear()}
      />
    </AccordionPanel>
  );
}
