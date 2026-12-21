/**
 * Convert page: paste or load a report, convert it, see where it stopped
 * or the result in five sections, validate, download or send.
 * States: draft, working, failed, converted, valid, not valid, offline.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-085 FR-086] [Corpus: journeys UJ-UIR-201]
 */
import type { WorkSession } from '@metar/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';

import { useConvertDraft } from '@/hooks/useConvertDraft';
import { useConvertRun } from '@/hooks/useConvertRun';
import { useHistory } from '@/hooks/useHistory';
import { useSiteTermsConvertGateState } from '@/hooks/useSiteTermsConvertGateState';
import { hasAcknowledgedSiteTerms } from '@/utils/privacyPreferences';
import { useWorkStore } from '@/hooks/useWorkStore';
import type { WorkReport } from '@/models/workReport';
import { apiUrl } from '@/utils/apiBase';
import { inputProblem } from '@/utils/convertFlow';
import { historyBackend } from '@/utils/historyBackend';
import { stemFromFirstTac } from '@/utils/outputFilename';
import {
  copyReportXml,
  downloadReportXml,
  downloadReportsZip,
} from '@/utils/workDownloads';
import { WORK_COPY, recentLabel } from '@/utils/workPagesCopy';
import {
  activeReport,
  getWorkState,
  removeReport,
  setWorkState,
} from '@/utils/workStore';
import { TermsConsentGate } from '../TermsConsentGate';
import { WorkIcon } from '../workpages/WorkIcons';
import { ConvertInputPanel } from './ConvertInputPanel';
import { ConvertOptionsDrawer } from './ConvertOptionsDrawer';
import { ConvertRecentDrawer } from './ConvertRecentDrawer';
import { ConvertResultPanel, type ResultSection } from './ConvertResultPanel';
import {
  ConvertDraftPanel,
  ConvertFailedPanel,
  ConvertOfflinePanel,
  ConvertWorkingPanel,
} from './ConvertStatusPanels';

/** Most items the Recent drawer lists. */
const RECENT_COUNT = 4;

/**
 * Pages Convert opens.
 * @example
 * const target = 'results';
 */
export type ConvertTarget = 'results' | 'history' | 'dissemination';

/**
 * Props for {@link ConvertPage}.
 * @example
 * // <ConvertPage {...props} />
 */
export interface ConvertPageProps {
  accessToken?: string;
  isGuest: boolean;
  onRequestLogin: () => void;
  onOpenRule: (code: string) => void;
  onNavigate: (target: ConvertTarget) => void;
  /** Report handed over from Live map or History. */
  pendingTac?: string | null;
  onPendingTacConsumed?: () => void;
  /** Convert the handed-over report at once and open Results (Live feed). */
  pendingOpensResults?: boolean;
}

/** The panel under the input for the current state. */
function StagePanel(props: {
  phase: ReturnType<typeof useConvertRun>['phase'];
  run: ReturnType<typeof useConvertRun>;
  report: WorkReport | null;
  children: (report: WorkReport) => JSX.Element;
  onEdit: () => void;
  onRetry: () => void;
  onOpenRule: (code: string) => void;
}) {
  const { phase, run, report } = props;
  if (phase === 'working') {
    return <ConvertWorkingPanel progress={run.progress} onCancel={run.cancel} />;
  }
  if (phase === 'offline' && run.offline) {
    return (
      <ConvertOfflinePanel
        facts={run.offline}
        onRetry={props.onRetry}
        statusUrl={apiUrl('/health')}
      />
    );
  }
  if (!report) {
    return <ConvertDraftPanel />;
  }
  if (report.outcome === 'failed') {
    return (
      <ConvertFailedPanel
        report={report}
        onEdit={props.onEdit}
        onOpenRule={props.onOpenRule}
      />
    );
  }
  return props.children(report);
}

/**
 * Convert page.
 * @example
 * // <ConvertPage isGuest onRequestLogin={() => {}} onOpenRule={() => {}} onNavigate={() => {}} />
 */
export function ConvertPage(props: ConvertPageProps) {
  const { accessToken, pendingTac, onPendingTacConsumed } = props;
  const backend = useMemo(() => historyBackend(accessToken), [accessToken]);
  const store = useWorkStore();
  const draft = useConvertDraft(backend);
  const run = useConvertRun(backend, accessToken);
  const history = useHistory(backend);
  const terms = useSiteTermsConvertGateState();
  const afterTerms = useRef<(() => void) | null>(null);
  const [drawer, setDrawer] = useState<'none' | 'options' | 'recent'>('none');
  const [open, setOpen] = useState<ResultSection | null>('val');
  const [inputError, setInputError] = useState<string | null>(null);
  const report = activeReport(store);

  const { load, cancelPendingSave } = draft;
  const { run: runConvert } = run;
  const { pendingOpensResults, onNavigate } = props;
  useEffect(() => {
    if (!pendingTac) {
      return;
    }
    load(pendingTac);
    onPendingTacConsumed?.();
    if (!pendingOpensResults || !hasAcknowledgedSiteTerms()) {
      return;
    }
    // Live feed: convert now and open Results when a report was made.
    cancelPendingSave();
    const before = getWorkState().reports.length;
    void runConvert(pendingTac, getWorkState().options).then(() => {
      if (getWorkState().reports.length > before) {
        onNavigate('results');
      }
    });
  }, [
    pendingTac,
    onPendingTacConsumed,
    load,
    pendingOpensResults,
    runConvert,
    cancelPendingSave,
    onNavigate,
  ]);

  const convert = () => {
    if (run.phase === 'working') {
      return;
    }
    const problem = inputProblem(draft.text, draft.options);
    setInputError(problem);
    if (problem) {
      return;
    }
    if (!hasAcknowledgedSiteTerms()) {
      afterTerms.current = convert;
      terms.setSiteTermsConvertGateOpen(true);
      return;
    }
    draft.cancelPendingSave();
    setOpen('val');
    void run.run(draft.text, draft.options).then(() => void history.reload());
  };

  const focusEditor = () => document.getElementById('convert-tac')?.focus();
  const recent = history.sessions
    .filter((session) => !session.deleted_at)
    .slice(0, RECENT_COUNT);
  const openItem = (session: WorkSession) => {
    setDrawer('none');
    draft.load(session.manual_tac);
    // The text is already in History: only an edit saves a draft.
    draft.cancelPendingSave();
    setWorkState({ draftSessionId: session.status === 'draft' ? session.id : null });
  };
  const copy = async (item: WorkReport) => {
    const ok = await copyReportXml(item);
    if (ok) {
      toast.success(WORK_COPY.copied);
    } else {
      toast.error(WORK_COPY.copyFailed);
    }
  };

  return (
    <main
      className="wp-page"
      data-testid="convert-shell"
      aria-labelledby="convert-title"
    >
      <div className="wp-head">
        <h1 id="convert-title" className="wp-h1">
          {WORK_COPY.convertTitle}
        </h1>
        <div className="wp-head__actions">
          <button
            type="button"
            className="wp-btn wp-btn--ghost"
            aria-haspopup="dialog"
            onClick={() => setDrawer('recent')}
            data-testid="convert-open-recent"
          >
            {recentLabel(recent.length)}
          </button>
          <button
            type="button"
            className="wp-btn"
            aria-haspopup="dialog"
            onClick={() => setDrawer('options')}
            data-testid="convert-settings-cog"
          >
            <WorkIcon name="options" size={14} />
            {WORK_COPY.options}
          </button>
        </div>
      </div>
      <ConvertInputPanel
        text={draft.text}
        detected={draft.detected}
        failed={report?.outcome === 'failed' && run.phase === 'idle'}
        working={run.phase === 'working'}
        canDownload={Boolean(report?.xml) && run.phase !== 'working'}
        inputError={inputError}
        serviceError={run.error}
        onText={(text) => {
          setInputError(null);
          draft.setText(text);
        }}
        onExample={draft.pickExample}
        onReset={() => {
          setInputError(null);
          draft.reset();
        }}
        onConvert={convert}
        onDownloadLatest={() => report && downloadReportXml(report)}
      />
      <StagePanel
        phase={run.phase}
        run={run}
        report={report}
        onEdit={focusEditor}
        onRetry={convert}
        onOpenRule={props.onOpenRule}
      >
        {(item) => (
          <ConvertResultPanel
            report={item}
            files={store.reports}
            open={open}
            onToggle={(section) =>
              setOpen((current) => (current === section ? null : section))
            }
            validating={run.validating}
            onValidate={() => void run.validate(item)}
            onCopy={() => void copy(item)}
            onReview={() => props.onNavigate('results')}
            onSend={() => props.onNavigate('dissemination')}
            onOpenRule={props.onOpenRule}
            onDownload={downloadReportXml}
            onRemove={removeReport}
            onZip={() => void downloadReportsZip(store.reports)}
          />
        )}
      </StagePanel>
      <ConvertOptionsDrawer
        open={drawer === 'options'}
        onClose={() => setDrawer('none')}
        options={draft.options}
        detected={draft.detected}
        savedName={stemFromFirstTac(draft.text)}
        isGuest={props.isGuest}
        uploadError={draft.uploadError}
        onOptions={draft.setOptions}
        onUpload={(file) => void draft.upload(file)}
        onSignIn={props.onRequestLogin}
      />
      <TermsConsentGate
        open={terms.siteTermsConvertGateOpen}
        onOpenChange={terms.setSiteTermsConvertGateOpen}
        onAcknowledge={() => {
          terms.completeSiteTermsAcknowledgement();
          const next = afterTerms.current;
          afterTerms.current = null;
          next?.();
        }}
      />
      <ConvertRecentDrawer
        open={drawer === 'recent'}
        onClose={() => setDrawer('none')}
        items={recent}
        onOpenItem={openItem}
        onOpenHistory={() => {
          setDrawer('none');
          props.onNavigate('history');
        }}
      />
    </main>
  );
}
