/**
 * Privacy and analytics page: the current choice, a switch for usage
 * analytics and one for error reports (each change is recorded at once),
 * essential storage, the choice on record, and the operator's rights:
 * a copy of the data, delete, and a contact.
 * [Corpus: fr FR-100] [Corpus: tech-spec TR-17] [Corpus: ui-style §Privacy]
 */

import { useState } from 'react';

import { useAppPreferences } from '@/hooks/useAppPreferences';
import { useConsent } from '@/hooks/useConsent';
import { formatUtcDateTime } from '@/utils/appPreferences';
import type { AppView } from '@/utils/appRoutes';
import { doNotTrackSignal, getClientId } from '@/utils/consent';
import { chooseConsent, deleteCollectedData } from '@/utils/consentActions';
import { downloadJson } from '@/utils/downloadJson';
import { exportPrivacyData } from '@/utils/privacyApi';
import {
  ERRORS_COLLECTED,
  ESSENTIAL_COLLECTED,
  PRIVACY_COPY,
  PRIVACY_NOTICE,
  USAGE_COLLECTED,
  privacyVerdict,
  recordLine,
} from '@/utils/privacyPageCopy';
import { PageHead } from './page/PageParts';
import { ConfirmDialog } from './page/ConfirmDialog';
import { CollectedDetails, ConsentCategory } from './PrivacyParts';
import { ShellLink } from './ShellLink';
import { Button } from './ui/button';

/**
 * Props for {@link PrivacyPage}.
 * @example
 * const _ = true;
 */
export interface PrivacyPageProps {
  /** Open a page without a reload. */
  onNavigate: (view: AppView) => void;
}

/** Status line after an action. */
type Status = { tone: 'ok' | 'error'; text: string } | null;

/**
 * Side panel: the choice on record and the rights actions.
 */
function RightsPanel(props: {
  record: ReturnType<typeof useConsent>;
  showLocal: boolean;
  onExport: () => void;
  onAskDelete: () => void;
  busy: boolean;
}) {
  const when = props.record
    ? `Set ${formatUtcDateTime(new Date(props.record.recordedAt), props.showLocal)}`
    : 'Not set yet';
  return (
    <aside className="pg-side">
      <section
        aria-labelledby="privacy-record-heading"
        className="pg-panel pg-edge pg-card--16"
      >
        <h2
          id="privacy-record-heading"
          className="pg-h2"
          style={{ margin: '0 0 calc(8 * var(--px))', fontWeight: 600 }}
        >
          {PRIVACY_COPY.recordHeading}
        </h2>
        <p
          className="pg-secondary"
          style={{ margin: 0 }}
          data-testid="privacy-record-line"
        >
          {recordLine(props.record)}
        </p>
        <p
          className="pg-hint"
          style={{ marginTop: 'calc(4 * var(--px))' }}
          data-testid="privacy-record-when"
        >
          {when} · We ask again after {PRIVACY_NOTICE.reAsk}.
        </p>
        <p
          className="pg-hint"
          style={{ marginTop: 'calc(4 * var(--px))' }}
          data-testid="privacy-dnt"
        >
          Browser &quot;do not track&quot; signal:{' '}
          {doNotTrackSignal()
            ? 'detected. The app does not ask, and sends nothing unless you turn it on here.'
            : 'none detected'}
        </p>
      </section>
      <section
        aria-labelledby="privacy-rights-heading"
        className="pg-panel pg-edge pg-edge--primary pg-card--16"
      >
        <h2
          id="privacy-rights-heading"
          className="pg-h2"
          style={{ margin: '0 0 calc(8 * var(--px))', fontWeight: 600 }}
        >
          {PRIVACY_COPY.rightsHeading}
        </h2>
        <div
          className="pg-row-split"
          style={{
            flexWrap: 'nowrap',
            borderTop: '1px solid var(--rule)',
            paddingTop: 'calc(10 * var(--px))',
          }}
        >
          <span>{PRIVACY_COPY.rightCopy}</span>
          <Button
            type="button"
            variant="outline"
            disabled={props.busy}
            data-testid="privacy-export"
            onClick={props.onExport}
          >
            {PRIVACY_COPY.request}
          </Button>
        </div>
        <div className="pg-row-split" style={{ flexWrap: 'nowrap' }}>
          <span>{PRIVACY_COPY.rightDelete}</span>
          <Button
            type="button"
            variant="outline"
            className="pg-btn-danger"
            aria-haspopup="dialog"
            disabled={props.busy}
            data-testid="privacy-delete"
            onClick={props.onAskDelete}
          >
            {PRIVACY_COPY.delete}
          </Button>
        </div>
        <div className="pg-row-split" style={{ flexWrap: 'nowrap' }}>
          <span>{PRIVACY_COPY.rightAsk}</span>
          <Button asChild variant="outline">
            <a href={`mailto:${PRIVACY_NOTICE.contact}`} data-testid="privacy-email">
              {PRIVACY_COPY.email}
            </a>
          </Button>
        </div>
        <p className="pg-hint" style={{ marginTop: 'calc(10 * var(--px))' }}>
          Data controller: {PRIVACY_NOTICE.controller}. You can also complain to your
          data protection authority.
        </p>
        <p className="pg-hint" style={{ marginTop: 'calc(4 * var(--px))' }}>
          {PRIVACY_NOTICE.noticeUrl ? (
            <a href={PRIVACY_NOTICE.noticeUrl}>{PRIVACY_COPY.fullNotice}</a>
          ) : (
            <span data-testid="privacy-notice-placeholder">
              {PRIVACY_COPY.fullNotice} [link to the full privacy notice]
            </span>
          )}
        </p>
      </section>
    </aside>
  );
}

/**
 * Privacy and analytics page.
 *
 * @param props.onNavigate - Open a page without a reload
 * @example
 * const _ = true;
 */
export function PrivacyPage({ onNavigate }: PrivacyPageProps) {
  const record = useConsent();
  const { showLocalTime } = useAppPreferences();
  const [status, setStatus] = useState<Status>(null);
  const [deleted, setDeleted] = useState<{ events: number; reports: number } | null>(
    null,
  );
  const [askDelete, setAskDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const analytics = record?.analytics === true;
  const errors = record?.errorReports === true;
  const verdict = privacyVerdict(analytics, errors, deleted);

  const choose = async (nextAnalytics: boolean, nextErrors: boolean) => {
    setDeleted(null);
    const result = await chooseConsent(nextAnalytics, nextErrors, 'privacy_page');
    setStatus(
      result.recordedOnServer ? null : { tone: 'error', text: PRIVACY_COPY.notReached },
    );
  };

  const runExport = async () => {
    setBusy(true);
    try {
      const copy = await exportPrivacyData(getClientId());
      downloadJson('tac-to-iwxxm-privacy-data.json', copy);
      setStatus({
        tone: 'ok',
        text: `A copy was downloaded: ${copy.usage_events.length} usage events, ${copy.error_reports.length} error reports, and ${copy.consent_history.length} consent records.`,
      });
    } catch {
      setStatus({ tone: 'error', text: PRIVACY_COPY.exportFailed });
    } finally {
      setBusy(false);
    }
  };

  const runDelete = async () => {
    setBusy(true);
    try {
      const result = await deleteCollectedData();
      setDeleted({
        events: result.deleted_usage_events,
        reports: result.deleted_error_reports,
      });
      setStatus(null);
      setAskDelete(false);
    } catch {
      setStatus({ tone: 'error', text: PRIVACY_COPY.deleteFailed });
      setAskDelete(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main
      className="pg"
      data-testid="privacy-page"
      aria-labelledby="privacy-page-title"
    >
      <PageHead
        titleId="privacy-page-title"
        title={PRIVACY_COPY.title}
        sub={PRIVACY_COPY.sub}
        crumb={
          <>
            <ShellLink view="profile" onNavigate={onNavigate}>
              {PRIVACY_COPY.crumbProfile}
            </ShellLink>{' '}
            <span className="pg-crumb-sep" aria-hidden="true">
              /
            </span>{' '}
            <span className="pg-crumb-here">{PRIVACY_COPY.title}</span>
          </>
        }
      />
      <section
        aria-labelledby="privacy-verdict"
        className={`pg-panel pg-edge ${verdict.anyOn ? 'pg-edge--success' : 'pg-edge--muted'}`}
      >
        <div className="pg-verdict" data-on={verdict.anyOn ? 'true' : 'false'}>
          <div style={{ flex: '1 1 calc(280 * var(--px))' }}>
            <h2
              id="privacy-verdict"
              role="status"
              className="pg-big"
              data-testid="privacy-verdict"
            >
              {verdict.head}
            </h2>
            <p style={{ margin: 'calc(4 * var(--px)) 0 0', fontWeight: 600 }}>
              {verdict.sub}
            </p>
          </div>
          {verdict.anyOn ? (
            <Button
              type="button"
              variant="outline"
              data-testid="privacy-all-off"
              onClick={() => void choose(false, false)}
            >
              {PRIVACY_COPY.turnAllOff}
            </Button>
          ) : null}
        </div>
      </section>
      {status ? (
        <p
          className="pg-status"
          role={status.tone === 'error' ? 'alert' : 'status'}
          data-tone={status.tone}
          data-testid="privacy-status"
        >
          {status.text}
        </p>
      ) : null}
      <div className="pg-cols">
        <div className="pg-maincol pg-stack">
          <ConsentCategory
            testId="privacy-usage"
            title={PRIVACY_COPY.usageTitle}
            body={PRIVACY_COPY.usageBody}
            rows={USAGE_COLLECTED}
            on={analytics}
            onChange={(on) => void choose(on, errors)}
          />
          <ConsentCategory
            testId="privacy-errors"
            title={PRIVACY_COPY.errorsTitle}
            body={PRIVACY_COPY.errorsBody}
            rows={ERRORS_COLLECTED}
            on={errors}
            onChange={(on) => void choose(analytics, on)}
          />
          <section className="pg-panel pg-edge" data-testid="privacy-essential">
            <div className="pg-cat">
              <div style={{ flex: '1 1 calc(320 * var(--px))', minWidth: 0 }}>
                <h2 className="pg-h2-cat">{PRIVACY_COPY.essentialTitle}</h2>
                <p
                  className="pg-secondary"
                  style={{ margin: 'calc(2 * var(--px)) 0 0' }}
                >
                  {PRIVACY_COPY.essentialBody}
                </p>
              </div>
              <span className="pg-on">{PRIVACY_COPY.alwaysOn}</span>
            </div>
            <CollectedDetails rows={ESSENTIAL_COLLECTED} />
          </section>
        </div>
        <RightsPanel
          record={record}
          showLocal={showLocalTime}
          busy={busy}
          onExport={() => void runExport()}
          onAskDelete={() => setAskDelete(true)}
        />
      </div>
      <ConfirmDialog
        testId="privacy-delete-dialog"
        open={askDelete}
        onOpenChange={setAskDelete}
        busy={busy}
        title={PRIVACY_COPY.deleteTitle}
        body={PRIVACY_COPY.deleteBody}
        cancelLabel={PRIVACY_COPY.cancel}
        confirmLabel={PRIVACY_COPY.confirmDelete}
        onConfirm={() => void runDelete()}
      />
    </main>
  );
}
