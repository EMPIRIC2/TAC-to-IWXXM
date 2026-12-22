/**
 * Station health content under the head: loading and error states, then
 * the verdict, the stations panel, Needs action and the definitions.
 * [Corpus: ui-style] [Corpus: fr FR-090..FR-097]
 */

import { Button } from '@/app/components/ui/button';
import type { AppView } from '@/utils/appRoutes';
import { BetaApiError } from '@/utils/betaApi';
import {
  BETA_LOAD_FAILED,
  BETA_LOADING_LABEL,
  BETA_RETRY_LABEL,
} from '@/utils/betaPagesCopy';
import type { HealthOverview } from '@/utils/stationHealthOverviewApi';
import {
  healthTiles,
  healthVerdict,
  type HealthPageValues,
} from '@/utils/stationHealthPageCells';
import { stationsCsv, saveBlob } from '@/utils/stationHealthPageCsv';
import { filterCount, inScope, shownStations } from '@/utils/stationHealthPageModel';
import { SH_API_ERRORS } from '@/utils/stationHealthPageCopyForms';
import { periodName } from '@/utils/stationHealthPageRange';
import { HealthCompare } from './HealthCompare';
import { HealthHowMeasured } from './HealthHowMeasured';
import { HealthNeedsAction } from './HealthNeedsAction';
import { HealthStations } from './HealthStations';
import { HealthVerdict } from './HealthVerdict';
import type { HealthOverviewState } from './useHealthOverview';
import type { HealthPageState } from './useHealthPageState';

/**
 * Props for {@link HealthContent}.
 * @example
 * const _ = true;
 */
export interface HealthContentProps {
  /** Overview load state. */
  overview: HealthOverviewState;
  /** Values with defaults. */
  values: HealthPageValues;
  /** Page state. */
  ui: HealthPageState;
  /** Open a page without a reload. */
  onNavigate: (view: AppView, search?: string) => void;
  /** Whether the page is signed in (the load sent a token). */
  signedIn: boolean;
}

/**
 * Error message of a failed load: the API detail for a bad custom range,
 * "session ended" for a 401 when a token was sent, else the shared text.
 *
 * @param error - Caught value
 * @param tokenSent - Whether the load sent a Bearer token
 * @returns Message
 * @example
 * const _ = true;
 */
function loadErrorText(error: unknown, tokenSent: boolean): string {
  const status = error instanceof BetaApiError ? error.status : 0;
  if (status === 400) {
    return (error as BetaApiError).message;
  }
  return status === 401 && tokenSent ? SH_API_ERRORS.e401 : BETA_LOAD_FAILED;
}

/**
 * Content under the head.
 *
 * @param props - See {@link HealthContentProps}
 * @example
 * const _ = true;
 */
export function HealthContent({
  overview,
  values,
  ui,
  onNavigate,
  signedIn,
}: HealthContentProps) {
  if (overview.error) {
    return (
      <section className="bp-panel bp-edge bp-edge-bad" data-testid="health-error">
        <div className="bp-bar">
          <p
            role="alert"
            className="bp-grow"
            style={{ margin: 0 }}
            data-testid="health-error-text"
          >
            {loadErrorText(overview.error, signedIn)}
          </p>
          <Button
            variant="outline"
            onClick={overview.reload}
            data-testid="health-retry"
          >
            {BETA_RETRY_LABEL}
          </Button>
        </div>
      </section>
    );
  }
  if (!overview.data) {
    return (
      <p role="status" className="bp-panel bp-empty" data-testid="health-loading">
        {BETA_LOADING_LABEL}
      </p>
    );
  }
  return (
    <HealthLoaded
      data={overview.data}
      values={values}
      ui={ui}
      onNavigate={onNavigate}
    />
  );
}

/**
 * Loaded content.
 *
 * @param props - Overview, values, page state and navigation
 * @example
 * const _ = true;
 */
function HealthLoaded({
  data,
  values,
  ui,
  onNavigate,
}: Omit<HealthContentProps, 'overview' | 'signedIn'> & { data: HealthOverview }) {
  const scope = data.stations.filter((s) => inScope(s, ui.filters));
  const rows = shownStations(scope, ui.status, ui.sort.sort, ui.sort.dir);
  const compared = ui.sel
    .map((id) => data.stations.find((s) => s.icao === id))
    .filter((s) => s !== undefined);
  const anyFilter =
    filterCount(ui.filters) > 0 || ui.status !== 'all' || Boolean(ui.filters.q.trim());
  const feed = (icao: string, product?: string) =>
    onNavigate('feed', `?station=${icao}${product ? `&product=${product}` : ''}`);
  return (
    <>
      <HealthVerdict
        verdict={healthVerdict(scope, periodName(ui.period))}
        tiles={healthTiles(scope)}
        status={ui.status}
        onShowBad={ui.showBad}
        onTile={ui.pressTile}
      />
      <HealthStations
        q={ui.filters.q}
        onQ={(v) => ui.setFilter('q', v)}
        status={ui.status}
        onStatus={ui.setStatus}
        view={ui.view}
        onView={ui.setView}
        anyFilter={anyFilter}
        onClear={ui.clearFilters}
        sel={ui.sel}
        onToggle={ui.toggle}
        onShow={(icao) => ui.show(icao)}
        onCompare={ui.openCompare}
        compare={
          ui.cmp && compared.length > 0 ? (
            <HealthCompare
              stations={compared}
              target={values.target}
              onLiveFeed={(icao) => feed(icao)}
              onClearSelection={ui.clearSelection}
              onClose={ui.closeCompare}
            />
          ) : null
        }
        rows={rows}
        total={data.stations.length}
        sort={ui.sort}
        onSort={ui.sortBy}
        target={values.target}
        targetNote={values.note}
        onExport={() =>
          saveBlob(
            new Blob([stationsCsv(rows)], { type: 'text/csv;charset=utf-8' }),
            `station-health-${data.window || 'custom'}.csv`,
          )
        }
      />
      <div className="bp-stack">
        <HealthNeedsAction
          needs={data.needs_action}
          stationCount={data.stations.length}
          target={values.target}
          open={ui.section === 'act'}
          onToggle={() => ui.toggleSection('act')}
          onViewFeed={feed}
          onOpenIncident={ui.newIncident}
          onSetSchedules={() => ui.setSchedules(true)}
          onIncidentLog={ui.showLog}
        />
        <HealthHowMeasured
          target={values.target}
          targetNote={values.note}
          open={ui.section === 'how'}
          onToggle={() => ui.toggleSection('how')}
          onNavigate={onNavigate}
        />
      </div>
    </>
  );
}
