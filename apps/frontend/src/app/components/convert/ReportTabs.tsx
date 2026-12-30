/**
 * Tab of each report: its station with the number of errors or the time, a
 * button for one more report, and one that removes the report in use.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-111]
 */
import { GUIDED_COPY, removeReportLabel, toFix } from '@/utils/convertGuidedCopy';
import { reportName, type ReportName } from '@/utils/reportName';
import type { ReportSlice } from '@/utils/reportList';

/**
 * Props for {@link ReportTabs}.
 * @example
 * // <ReportTabs reports={reports} index={0} errors={[0, 1]} … />
 */
export interface ReportTabsProps {
  reports: readonly ReportSlice[];
  /** Report in use. */
  index: number;
  /** Errors of each report; null while they are not known. */
  errors: readonly (number | null)[];
  /** Whether a run goes on; then no report is added or removed. */
  isRunning: boolean;
  onPick: (index: number) => void;
  onAdd: () => void;
  onRemove: () => void;
}

/**
 * Tabs of the reports.
 * @example
 * // <ReportTabs reports={reports} index={0} errors={[0, 1]} … />
 */
export function ReportTabs(props: ReportTabsProps) {
  const { reports, index, isRunning } = props;
  const isMixed = new Set(reports.map((report) => report.type)).size > 1;
  const names = reports.map(({ type, text }) => reportName(type, text));
  return (
    <div className="tq-tabs">
      <div role="group" aria-label={GUIDED_COPY.reports} className="tq-tabs__list">
        {reports.map(({ type }, place) => {
          const { place: station, time } = names[place] as ReportName;
          const errors = props.errors[place] ?? 0;
          return (
            <button
              key={place}
              type="button"
              className="tq-tab"
              aria-pressed={place === index}
              onClick={() => props.onPick(place)}
            >
              <span className="wp-mono tq-tab__name">
                {station || GUIDED_COPY.newReport}
              </span>{' '}
              {isMixed ? <span>{type} </span> : null}
              {errors > 0 ? (
                <span className="tq-tab__errors">
                  <span aria-hidden="true">✕ </span>
                  {toFix(errors)}
                </span>
              ) : (
                <span>{time}</span>
              )}
            </button>
          );
        })}
        <button
          type="button"
          className="tq-tab tq-tab--add"
          disabled={isRunning}
          onClick={props.onAdd}
        >
          <span aria-hidden="true">+ </span>
          {GUIDED_COPY.addReport}
        </button>
      </div>
      <button
        type="button"
        className="wp-btn wp-btn--ghost"
        disabled={isRunning}
        onClick={props.onRemove}
      >
        {removeReportLabel((names[index] as ReportName).place)}
      </button>
    </div>
  );
}
