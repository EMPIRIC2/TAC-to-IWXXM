/**
 * Station health head: title, period line, Period select with a custom date
 * range, Filters toggle and Audit report button.
 * [Corpus: ui-style §Page frame] [Corpus: fr FR-090..FR-097]
 */

import { Button } from '@/app/components/ui/button';
import { fill, SH } from '@/utils/stationHealthPageCopy';
import { PERIOD_ORDER, type HealthPeriod } from '@/utils/stationHealthPageRange';
import { BetaPageHead } from '../BetaPrimitives';
import { HEALTH_FILTERS_ID } from './healthDom';

/**
 * Props for {@link HealthHead}.
 * @example
 * const _ = true;
 */
export interface HealthHeadProps {
  /** Line under the title. */
  sub: string;
  /** Period choice. */
  period: HealthPeriod;
  /** Pick a period. */
  onPeriod: (period: HealthPeriod) => void;
  /** Custom start date. */
  from: string;
  /** Custom end date. */
  to: string;
  /** Change the start date. */
  onFrom: (value: string) => void;
  /** Change the end date. */
  onTo: (value: string) => void;
  /** Custom range error, or null. */
  rangeError: string | null;
  /** Whether the filter panel is open. */
  filtersOpen: boolean;
  /** Number of filters set. */
  filterCount: number;
  /** Open or close the filter panel. */
  onToggleFilters: () => void;
  /** Open the audit report drawer. */
  onAudit: () => void;
}

/**
 * Page head.
 *
 * @param props - See {@link HealthHeadProps}
 * @example
 * const _ = true;
 */
export function HealthHead(props: HealthHeadProps) {
  const custom = props.period === 'custom';
  return (
    <BetaPageHead
      pageId="health"
      title={SH.title}
      sub={props.sub}
      actions={
        <>
          <select
            className="bp-in bp-in--auto"
            aria-label={SH.period}
            value={props.period}
            onChange={(e) => props.onPeriod(e.target.value as HealthPeriod)}
            data-testid="health-period"
          >
            {PERIOD_ORDER.map((p) => (
              <option key={p} value={p}>
                {SH.periods[p]}
              </option>
            ))}
          </select>
          {custom ? (
            <div
              role="group"
              aria-label={SH.dateRange}
              className="bp-actions"
              style={{ minWidth: 0 }}
              data-testid="health-range"
            >
              <input
                className="bp-in"
                type="date"
                aria-label={SH.fromDate}
                value={props.from}
                onChange={(e) => props.onFrom(e.target.value)}
                aria-invalid={props.rangeError ? true : undefined}
                style={{ width: 'calc(150 * var(--px))' }}
                data-testid="health-range-from"
              />
              <span className="bp-fg-muted">{SH.toWord}</span>
              <input
                className="bp-in"
                type="date"
                aria-label={SH.toDate}
                value={props.to}
                onChange={(e) => props.onTo(e.target.value)}
                aria-invalid={props.rangeError ? true : undefined}
                style={{ width: 'calc(150 * var(--px))' }}
                data-testid="health-range-to"
              />
              {props.rangeError ? (
                <span className="bp-err" role="alert" data-testid="health-range-error">
                  {props.rangeError}
                </span>
              ) : null}
            </div>
          ) : null}
          <Button
            variant="outline"
            aria-expanded={props.filtersOpen}
            aria-controls={HEALTH_FILTERS_ID}
            onClick={props.onToggleFilters}
            data-testid="health-filters-toggle"
          >
            {props.filterCount
              ? fill(`${SH.filters} ({n})`, { n: props.filterCount })
              : SH.filters}
          </Button>
          <Button
            aria-haspopup="dialog"
            onClick={props.onAudit}
            data-testid="health-audit-open"
          >
            {SH.audit}
          </Button>
        </>
      }
    />
  );
}
