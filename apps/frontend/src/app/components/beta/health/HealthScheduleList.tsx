/**
 * List of saved Station health schedules with an Edit button on each.
 * [Corpus: ui-style §Lists] [Corpus: fr FR-090..FR-097]
 */

import { Button } from '@/app/components/ui/button';
import { BETA_LOADING_LABEL, BETA_RETRY_LABEL } from '@/utils/betaPagesCopy';
import type { HealthSchedule } from '@/utils/stationHealthOverviewApi';
import { fill } from '@/utils/stationHealthPageCopy';
import { SH_SCHEDULE } from '@/utils/stationHealthPageCopyForms';
import { scheduleSummary } from '@/utils/stationHealthPageForms';

/**
 * Props for {@link HealthScheduleList}.
 * @example
 * const _ = true;
 */
export interface HealthScheduleListProps {
  /** Saved schedules, or null while loading. */
  schedules: readonly HealthSchedule[] | null;
  /** Load error, or empty. */
  error: string;
  /** Edit the schedule of a station. */
  onEdit: (icao: string) => void;
  /** Load again. */
  onRetry: () => void;
}

/**
 * Body of the list: error, loading, empty or rows.
 *
 * @param props - See {@link HealthScheduleListProps}
 * @example
 * const _ = true;
 */
function ListBody({ schedules, error, onEdit, onRetry }: HealthScheduleListProps) {
  if (error) {
    return (
      <div className="bp-actions" data-testid="health-sched-list-error">
        <span className="bp-err" role="alert" style={{ marginTop: 0 }}>
          {error}
        </span>
        <Button
          variant="outline"
          onClick={onRetry}
          data-testid="health-sched-list-retry"
        >
          {BETA_RETRY_LABEL}
        </Button>
      </div>
    );
  }
  if (schedules === null) {
    return (
      <p role="status" className="bp-small" style={{ margin: 0 }}>
        {BETA_LOADING_LABEL}
      </p>
    );
  }
  if (schedules.length === 0) {
    return (
      <p
        className="bp-small"
        style={{ margin: 0 }}
        data-testid="health-sched-list-empty"
      >
        {SH_SCHEDULE.empty}
      </p>
    );
  }
  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
      {schedules.map((s) => (
        <li
          key={s.icao}
          className="bp-rule-top"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'calc(12 * var(--px))',
            padding: 'calc(8 * var(--px)) 0',
          }}
          data-testid={`health-sched-item-${s.icao}`}
        >
          <div className="bp-grow" style={{ minWidth: 0 }}>
            <span className="bp-mono" style={{ fontWeight: 600 }}>
              {s.icao}
            </span>
            <span className="bp-sub">{scheduleSummary(s)}</span>
            <span className="bp-sub">
              {s.set_by_me ? SH_SCHEDULE.byMe : SH_SCHEDULE.byOther}
            </span>
          </div>
          <Button
            variant="ghost"
            aria-label={fill(SH_SCHEDULE.editLabel, { id: s.icao })}
            onClick={() => onEdit(s.icao)}
            data-testid={`health-sched-edit-${s.icao}`}
          >
            {SH_SCHEDULE.edit}
          </Button>
        </li>
      ))}
    </ul>
  );
}

/**
 * Saved schedules.
 *
 * @param props - See {@link HealthScheduleListProps}
 * @example
 * const _ = true;
 */
export function HealthScheduleList(props: HealthScheduleListProps) {
  return (
    <section aria-labelledby="health-sched-list-h" data-testid="health-sched-list">
      <h3 id="health-sched-list-h" className="bp-lbl" style={{ fontWeight: 600 }}>
        {SH_SCHEDULE.list}
      </h3>
      <ListBody {...props} />
    </section>
  );
}
