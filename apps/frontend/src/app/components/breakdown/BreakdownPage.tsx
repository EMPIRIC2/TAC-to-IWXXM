/**
 * Breakdown page: each TAC group of one report, what it means, and the piece
 * of the IWXXM file that it wrote.
 * [Corpus: ui-style §Breakdown] [Corpus: fr FR-108] [Corpus: journeys UJ-103]
 */
import { useMemo, useState } from 'react';

import { useWorkStore } from '@/hooks/useWorkStore';
import type { WorkReport } from '@/models/workReport';
import type { AppView } from '@/utils/appRoutes';
import { breakdown } from '@/utils/breakdown/breakdown';
import { BREAKDOWN_COPY } from '@/utils/breakdownCopy';
import { WORK_COPY } from '@/utils/workPagesCopy';
import { activeReport, setWorkState } from '@/utils/workStore';
import { pickerLabel } from '../results/resultsModel';
import { ShellLink } from '../ShellLink';
import { WorkIcon } from '../workpages/WorkIcons';
import { BreakdownGroups } from './BreakdownGroups';
import { BreakdownTable } from './BreakdownTable';

type View = 'groups' | 'table';

const VIEWS: [View, string][] = [
  ['groups', BREAKDOWN_COPY.groups],
  ['table', BREAKDOWN_COPY.table],
];

/** Report picker, Edit in Convert, and the choice of view. */
function HeadTools(props: {
  reports: WorkReport[];
  report: WorkReport;
  view: View;
  onView: (view: View) => void;
  onNavigate: (view: AppView) => void;
}) {
  return (
    <>
      <select
        className="wp-in bd-bar__select"
        aria-label={BREAKDOWN_COPY.report}
        value={props.report.id}
        onChange={(event) => setWorkState({ activeId: event.target.value })}
        data-testid="breakdown-report-select"
      >
        {props.reports.map((item) => (
          <option key={item.id} value={item.id}>
            {pickerLabel(item)}
          </option>
        ))}
      </select>
      <ShellLink
        view="converter"
        onNavigate={props.onNavigate}
        className="wp-btn wp-btn--ghost"
      >
        {WORK_COPY.editInConvert}
      </ShellLink>
      <div role="group" aria-label={BREAKDOWN_COPY.view} className="flex pl-px">
        {VIEWS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            className="wp-seg"
            aria-pressed={props.view === id}
            onClick={() => props.onView(id)}
          >
            {label}
          </button>
        ))}
      </div>
    </>
  );
}

/** Groups or table of one report. */
function ReportBody({ report, view }: { report: WorkReport; view: View }) {
  const result = useMemo(() => breakdown(report), [report]);
  return view === 'groups' ? (
    <BreakdownGroups xml={report.xml ?? ''} result={result} />
  ) : (
    <BreakdownTable report={report} result={result} />
  );
}

/**
 * Breakdown page.
 * @param props.onNavigate - Open a page without a reload
 * @example
 * // <BreakdownPage onNavigate={() => {}} />
 */
export function BreakdownPage({ onNavigate }: { onNavigate: (view: AppView) => void }) {
  const store = useWorkStore();
  const [view, setView] = useState<View>('groups');
  const report = activeReport(store) ?? store.reports[0];
  return (
    <div className="wp-page bd-page" data-testid="breakdown-page">
      <header className="bd-bar">
        <ShellLink
          view="results"
          onNavigate={onNavigate}
          className="wp-btn wp-btn--ghost bd-bar__back"
        >
          <WorkIcon name="previous" size={14} />
          {BREAKDOWN_COPY.back}
        </ShellLink>
        <h1 id="breakdown-title" className="wp-h1 bd-bar__title">
          {BREAKDOWN_COPY.title}
        </h1>
        {report ? (
          <HeadTools
            reports={store.reports}
            report={report}
            view={view}
            onView={setView}
            onNavigate={onNavigate}
          />
        ) : null}
      </header>
      <main className="bd-body" aria-labelledby="breakdown-title">
        {report ? (
          <ReportBody key={report.id} report={report} view={view} />
        ) : (
          <section
            className="wp-panel wp-edge wp-tone-neutral bd-empty"
            data-testid="breakdown-empty"
          >
            <h2 className="bd-empty__title">{BREAKDOWN_COPY.emptyTitle}</h2>
            <p className="m-0 text-secondary-text">{BREAKDOWN_COPY.emptyBody}</p>
            <ShellLink
              view="converter"
              onNavigate={onNavigate}
              className="wp-btn wp-btn--primary"
            >
              {WORK_COPY.convertAReport}
            </ShellLink>
          </section>
        )}
      </main>
    </div>
  );
}
