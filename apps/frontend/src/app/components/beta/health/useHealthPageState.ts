/**
 * Screen state of the Station health Beta page: period, filters, status,
 * column view, sort, selection, compare, open sections and drawers.
 * [Corpus: ui-style] [Corpus: fr FR-090..FR-097]
 */

import { useState } from 'react';

import type { HealthIncident, HealthMetricId } from '@/utils/stationHealthOverviewApi';
import {
  EMPTY_FILTERS,
  nextSort,
  toggleSelection,
  viewSelection,
  type HealthFilters,
  type HealthSortKey,
  type HealthStatus,
  type HealthView,
} from '@/utils/stationHealthPageModel';
import { todayUtc, type HealthPeriod } from '@/utils/stationHealthPageRange';
import type { HealthIncidentTarget } from './HealthIncidentDrawer';
import { HEALTH_COMPARE_HEADING_ID, HEALTH_STATIONS_ID } from './healthDom';

/**
 * Open accordion section.
 * @example
 * const _ = true;
 */
export type HealthSection = 'none' | 'act' | 'how';

/**
 * Element to focus after an action that moves the operator to another part
 * of the page; `n` changes each time so the same target can be focused again.
 * @example
 * const _ = true;
 */
export interface HealthFocus {
  /** Element id. */
  id: string;
  /** Request number. */
  n: number;
}

/**
 * Page state and actions.
 *
 * @returns State values and the actions that change them
 * @example
 * const _ = true;
 */
export function useHealthPageState() {
  const today = todayUtc();
  const [period, setPeriod] = useState<HealthPeriod>('30d');
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [product, setProduct] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filters, setFilters] = useState<HealthFilters>(EMPTY_FILTERS);
  const [status, setStatus] = useState<HealthStatus>('all');
  const [view, setView] = useState<HealthView>('comp');
  const [sort, setSort] = useState<{ sort: HealthSortKey; dir: 1 | -1 }>({
    sort: 'rank',
    dir: 1,
  });
  const [sel, setSel] = useState<string[]>([]);
  const [cmp, setCmp] = useState(false);
  const [section, setSection] = useState<HealthSection>('none');
  const [audit, setAudit] = useState(false);
  const [schedules, setSchedules] = useState(false);
  const [incident, setIncident] = useState<HealthIncidentTarget | null>(null);
  const [incidentKey, setIncidentKey] = useState(0);
  const [log, setLog] = useState(false);
  const [logVersion, setLogVersion] = useState(0);
  const [focus, setFocus] = useState<HealthFocus | null>(null);
  const focusOn = (id: string) => setFocus((f) => ({ id, n: (f?.n ?? 0) + 1 }));

  const openIncident = (target: HealthIncidentTarget) => {
    setIncidentKey((n) => n + 1);
    setIncident(target);
  };

  return {
    period,
    setPeriod,
    from,
    setFrom,
    to,
    setTo,
    product,
    setProduct,
    filtersOpen,
    toggleFilters: () => setFiltersOpen((v) => !v),
    filters,
    setFilter: (key: keyof HealthFilters, value: string) =>
      setFilters((f) => ({ ...f, [key]: value })),
    clearFilters: () => {
      setFilters(EMPTY_FILTERS);
      setStatus('all');
      setProduct('');
    },
    status,
    setStatus,
    view,
    setView,
    sort,
    sortBy: (key: HealthSortKey) => setSort((s) => nextSort(s, key)),
    pressTile: (tile: HealthStatus & HealthView) => {
      const off = status === tile;
      setStatus(off ? 'all' : tile);
      setView(off ? 'comp' : tile);
    },
    showBad: () => {
      setStatus('bad');
      setView('comp');
      focusOn(HEALTH_STATIONS_ID);
    },
    sel,
    toggle: (icao: string) => setSel((s) => toggleSelection(s, icao)),
    show: (icao: string, moveFocus = true) => {
      setSel((s) => viewSelection(s, icao));
      setCmp(true);
      if (moveFocus) {
        focusOn(HEALTH_COMPARE_HEADING_ID);
      }
    },
    cmp,
    openCompare: () => {
      setCmp(true);
      focusOn(HEALTH_COMPARE_HEADING_ID);
    },
    closeCompare: () => setCmp(false),
    focus,
    clearSelection: () => {
      setSel([]);
      setCmp(false);
    },
    section,
    toggleSection: (id: Exclude<HealthSection, 'none'>) =>
      setSection((s) => (s === id ? 'none' : id)),
    audit,
    setAudit,
    schedules,
    setSchedules,
    incident,
    incidentKey,
    newIncident: (icao: string, metric: HealthMetricId | '') =>
      openIncident({ kind: 'new', icao, metric }),
    editIncident: (item: HealthIncident) => {
      setLog(false);
      openIncident({ kind: 'edit', incident: item });
    },
    closeIncident: () => setIncident(null),
    log,
    showLog: () => {
      setIncident(null);
      setLog(true);
    },
    closeLog: () => setLog(false),
    logVersion,
    bumpLog: () => setLogVersion((n) => n + 1),
  };
}

/**
 * Page state type.
 * @example
 * const _ = true;
 */
export type HealthPageState = ReturnType<typeof useHealthPageState>;
