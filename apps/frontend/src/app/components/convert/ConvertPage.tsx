/**
 * Convert page: write or load reports, convert them one after another, see
 * what each gave, fix, validate and download.
 * States: draft, working, failed, converted, valid, not valid, offline.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-085 FR-086 FR-111] [Corpus: journeys UJ-UIR-201]
 */
import type { WorkSession } from '@metar/shared';
import { useEffect, useMemo, useRef, useState } from 'react';

import { useAppPreferences } from '@/hooks/useAppPreferences';
import { useConvertDraft } from '@/hooks/useConvertDraft';
import { outputNameFor, useConvertRun, type RunJob } from '@/hooks/useConvertRun';
import { useHistory } from '@/hooks/useHistory';
import { useReportList } from '@/hooks/useReportList';
import { useSiteTermsConvertGateState } from '@/hooks/useSiteTermsConvertGateState';
import { hasAcknowledgedSiteTerms } from '@/utils/privacyPreferences';
import { useWorkStore } from '@/hooks/useWorkStore';
import type { WorkReport } from '@/models/workReport';
import { readAppPreferences, writeAppPreferences } from '@/utils/appPreferences';
import { inputProblem } from '@/utils/convertFlow';
import {
  convertedOf,
  placesNow,
  reportRows,
  rowsToDo,
  type ReportRow,
} from '@/utils/convertRows';
import { historyBackend } from '@/utils/historyBackend';
import { stemFromFirstTac } from '@/utils/outputFilename';
import type { ReportSlice } from '@/utils/reportList';
import { fieldAt } from '@/utils/tacForm/fieldAt';
import { downloadReportXml, downloadReportsZip } from '@/utils/workDownloads';
import { WORK_COPY, recentLabel } from '@/utils/workPagesCopy';
import { getWorkState, setWorkState } from '@/utils/workStore';
import { TermsConsentGate } from '../TermsConsentGate';
import { WorkIcon } from '../workpages/WorkIcons';
import { ConvertInputPanel } from './ConvertInputPanel';
import { ConvertOptionsDrawer } from './ConvertOptionsDrawer';
import { ConvertRecentDrawer } from './ConvertRecentDrawer';
import { ConvertResultPanel } from './ConvertResultPanel';
import { ConvertDraftPanel, ConvertOfflinePanel } from './ConvertStatusPanels';
import { fixPlace } from './rowLook';

/** Most items the Recent drawer lists. */
const RECENT_COUNT = 4;

/**
 * Pages Convert opens.
 * @example
 * const target = 'results';
 */
export type ConvertTarget = 'results' | 'history' | 'breakdown';

/**
 * Props for {@link ConvertPage}.
 * @example
 * // <ConvertPage {...props} />
 */
export interface ConvertPageProps {
  accessToken?: string;
  isGuest: boolean;
  onRequestLogin: () => void;
  onNavigate: (target: ConvertTarget) => void;
  /** Report handed over from Live map or History. */
  pendingTac?: string | null;
  onPendingTacConsumed?: () => void;
  /** Convert the handed-over report at once and open Results (Live feed). */
  pendingOpensResults?: boolean;
}

/** Run jobs for rows of the text. */
function jobsOf(rows: readonly ReportRow[], keepRemarks: boolean): RunJob[] {
  const { outputName } = getWorkState().options;
  return rowsToDo(rows).map(({ index, text, type }) => ({
    index,
    tac: text,
    product: type,
    keepRemarks,
    outputName: outputNameFor(text, outputName, index, rows.length),
  }));
}

/** Newest file of the text. */
function latestOf(reports: WorkReport[]): WorkReport | undefined {
  return [...reports].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).at(-1);
}

/** One file as XML, several as a ZIP file. */
function download(reports: WorkReport[]): void {
  if (reports.length > 1) {
    void downloadReportsZip(reports);
    return;
  }
  reports.forEach(downloadReportXml);
}

/**
 * Convert page.
 * @example
 * // <ConvertPage isGuest onRequestLogin={() => {}} onNavigate={() => {}} />
 */
export function ConvertPage(props: ConvertPageProps) {
  const { accessToken, pendingTac, onPendingTacConsumed } = props;
  const backend = useMemo(() => historyBackend(accessToken), [accessToken]);
  const store = useWorkStore();
  const draft = useConvertDraft(backend);
  const list = useReportList(draft.setText);
  const run = useConvertRun(backend, accessToken);
  const app = useAppPreferences();
  const history = useHistory(backend);
  const terms = useSiteTermsConvertGateState();
  const afterTerms = useRef<(() => void) | null>(null);
  const [drawer, setDrawer] = useState<'none' | 'options' | 'recent'>('none');
  const [inputError, setInputError] = useState<string | null>(null);
  const isRunning = run.phase === 'working';
  const rows = reportRows(store, app.keepRemarks, placesNow(store, run.left));
  const done = convertedOf(rows);
  const latest = latestOf(done);
  const hasResult = isRunning || rows.some((row) => row.report !== null);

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
    const { keepRemarks } = readAppPreferences();
    const jobs = jobsOf(reportRows(getWorkState(), keepRemarks, []), keepRemarks);
    void runConvert(jobs).then(() => {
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
    const jobs = jobsOf(rows, app.keepRemarks);
    // With a text but no job, every report is converted already.
    if (isRunning || (draft.text.trim() !== '' && jobs.length === 0)) {
      return;
    }
    const problem = inputProblem(draft.text, rows.length);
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
    // The draft keeps the reports that a stopped run leaves.
    const drafted = rows.length > 1 ? draft.saveNow() : undefined;
    void run.run(jobs, drafted).then(() => void history.reload());
  };
  const validate = (reports: WorkReport[]) => void run.validate(reports);
  const retry = () => {
    if (run.offline?.action === 'validate') {
      validate(done.filter((report) => report.validation.state !== 'passed'));
      return;
    }
    run.dismiss();
    convert();
  };
  /** A new text: the run of the old one ends. */
  const startNew = (load: () => void) => {
    run.cancel();
    run.dismiss();
    setInputError(null);
    load();
  };
  const fix = (row: ReportRow) => {
    const place = fixPlace(row);
    const field = place && fieldAt(row.type, row.text, place);
    if (field || !place?.end) {
      list.openAt(row.index, field);
      return;
    }
    // No field holds the group, so the text shows it.
    const slice = list.reports[row.index] as ReportSlice;
    const from = slice.start + slice.text.indexOf(row.text);
    list.select({ start: from + place.start, end: from + place.end });
  };
  const show = (target: ConvertTarget, report: WorkReport) => {
    setWorkState({ activeId: report.id });
    onNavigate(target);
  };

  const recent = history.sessions
    .filter((session) => !session.deleted_at)
    .slice(0, RECENT_COUNT);
  const openItem = (session: WorkSession) => {
    setDrawer('none');
    startNew(() => draft.load(session.manual_tac));
    // The text is already in History: only an edit saves a draft.
    draft.cancelPendingSave();
    setWorkState({ draftSessionId: session.status === 'draft' ? session.id : null });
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
        list={list}
        accessToken={accessToken}
        left={rowsToDo(rows).length}
        isRunning={isRunning}
        canDownload={latest !== undefined}
        inputError={inputError}
        serviceError={run.error}
        onEdit={() => setInputError(null)}
        onExample={(type) => startNew(() => draft.pickExample(type))}
        onReset={() => startNew(draft.reset)}
        onConvert={convert}
        onDownloadLatest={() => latest && downloadReportXml(latest)}
      />
      {run.offline ? <ConvertOfflinePanel facts={run.offline} onRetry={retry} /> : null}
      {hasResult ? (
        <ConvertResultPanel
          rows={rows}
          isRunning={isRunning}
          validating={run.validating}
          onStop={run.cancel}
          onValidate={validate}
          onDownload={download}
          onReview={(report) => show('results', report)}
          onBreakdown={(report) => show('breakdown', report)}
          onFix={fix}
        />
      ) : null}
      {hasResult || run.offline ? null : <ConvertDraftPanel />}
      <ConvertOptionsDrawer
        open={drawer === 'options'}
        onClose={() => setDrawer('none')}
        options={draft.options}
        savedName={stemFromFirstTac(draft.text)}
        isGuest={props.isGuest}
        uploadError={draft.uploadError}
        onOptions={draft.setOptions}
        onUpload={(file) => startNew(() => void draft.upload(file))}
        keepRemarks={app.keepRemarks}
        onKeepRemarks={(keepRemarks) =>
          void writeAppPreferences({ ...app, keepRemarks })
        }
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
