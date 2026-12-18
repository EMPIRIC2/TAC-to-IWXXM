/**
 * Station health Beta page (`/station-health`): did each station meet WMO
 * standards at the target, by compliance, reporting, quality and converter
 * views; compare up to four stations; audit report; expected schedules;
 * incidents and the incident log.
 * [Corpus: ui-style] [Corpus: fr FR-090..FR-097] [Corpus: tech-spec TR-13..TR-16] [Corpus: api]
 */

import { useEffect, useRef } from 'react';

import type { AppView } from '@/utils/appRoutes';
import { pageValues } from '@/utils/stationHealthPageCells';
import { SH } from '@/utils/stationHealthPageCopy';
import { overviewQuery, rangeError, rangeText } from '@/utils/stationHealthPageRange';
import { filterCount } from '@/utils/stationHealthPageModel';
import { readStationFromUrl, writeStationToUrl } from '@/utils/stationHealthUrl';
import { BetaNotice, BetaPageFrame } from '../BetaPrimitives';
import { HealthAuditDrawer } from './HealthAuditDrawer';
import { HealthContent } from './HealthContent';
import { HealthFilters } from './HealthFilters';
import { HealthHead } from './HealthHead';
import { HealthIncidentDrawer } from './HealthIncidentDrawer';
import { HealthIncidentLog } from './HealthIncidentLog';
import { HealthScheduleDrawer } from './HealthScheduleDrawer';
import { useHealthOverview } from './useHealthOverview';
import { useHealthPageState } from './useHealthPageState';

/**
 * Props for {@link StationHealthBetaPage}.
 * @example
 * const _ = true;
 */
export interface StationHealthBetaPageProps {
  /** Open a page without a reload, with an optional query string. */
  onNavigate: (view: AppView, search?: string) => void;
  /** Bearer token of the signed-in operator; undefined for a guest. */
  accessToken?: string;
}

/**
 * Station health Beta page.
 *
 * @param props - See {@link StationHealthBetaPageProps}
 * @example
 * const _ = true;
 */
export function StationHealthBetaPage({
  onNavigate,
  accessToken,
}: StationHealthBetaPageProps) {
  const ui = useHealthPageState();
  const custom = ui.period === 'custom';
  const badRange = custom ? rangeError(ui.from, ui.to) : null;
  const query = badRange ? null : overviewQuery(ui.period, ui.from, ui.to, ui.product);
  const overview = useHealthOverview(query, accessToken);
  const { data } = overview;
  const values = pageValues(data);
  // `?station=` from the address; null once the first answer has used it.
  const urlStation = useRef<string | null>(readStationFromUrl());
  const shownIcao = ui.cmp ? (ui.sel[0] ?? null) : null;

  useEffect(() => {
    const icao = urlStation.current;
    if (data && icao !== null) {
      urlStation.current = null;
      if (data.stations.some((s) => s.icao === icao)) {
        ui.show(icao, false);
      }
    }
  }, [data, ui]);

  useEffect(() => {
    if (urlStation.current === null) {
      writeStationToUrl(shownIcao);
    }
  }, [shownIcao, data]);

  const { focus } = ui;
  useEffect(() => {
    if (focus) {
      document.getElementById(focus.id)?.focus();
    }
  }, [focus]);

  const { stations } = values;
  const signIn = () => onNavigate('login');
  const changed = () => {
    overview.reload();
    ui.bumpLog();
  };
  return (
    <BetaPageFrame pageId="health">
      <HealthHead
        sub={rangeText(ui.period, data && !overview.loading ? data.range : null)}
        period={ui.period}
        onPeriod={ui.setPeriod}
        from={ui.from}
        to={ui.to}
        onFrom={ui.setFrom}
        onTo={ui.setTo}
        rangeError={badRange}
        filtersOpen={ui.filtersOpen}
        filterCount={filterCount(ui.filters)}
        onToggleFilters={ui.toggleFilters}
        onAudit={() => ui.setAudit(true)}
      />
      <BetaNotice
        pageId="health"
        summary={SH.noticeSummary}
        worksNow={SH.worksNow}
        notYet={values.notYet}
        onNavigate={onNavigate}
      />
      {ui.filtersOpen ? (
        <HealthFilters
          filters={ui.filters}
          onChange={ui.setFilter}
          product={ui.product}
          onProduct={ui.setProduct}
          countries={values.countries}
          cmoConfigured={values.cmoConfigured}
          onClear={ui.clearFilters}
        />
      ) : null}
      <HealthContent
        overview={overview}
        values={values}
        ui={ui}
        onNavigate={onNavigate}
        signedIn={Boolean(accessToken)}
      />
      <HealthAuditDrawer
        open={ui.audit}
        onClose={() => ui.setAudit(false)}
        target={values.target}
        cmo={values.cmo}
        token={accessToken}
      />
      <HealthScheduleDrawer
        open={ui.schedules}
        onClose={() => ui.setSchedules(false)}
        token={accessToken}
        stations={stations}
        onSignIn={signIn}
        onChanged={overview.reload}
      />
      <HealthIncidentDrawer
        key={ui.incidentKey}
        target={ui.incident}
        onClose={ui.closeIncident}
        token={accessToken}
        stations={stations}
        onSignIn={signIn}
        onChanged={changed}
        onShowLog={ui.showLog}
      />
      <HealthIncidentLog
        open={ui.log}
        onClose={ui.closeLog}
        token={accessToken}
        version={ui.logVersion}
        onEdit={ui.editIncident}
        onSignIn={signIn}
      />
    </BetaPageFrame>
  );
}
