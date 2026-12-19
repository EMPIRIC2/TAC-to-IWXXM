/**
 * "Stations in view" section of the Live map page: count and line; open,
 * the Show choice, the column toggle, CSV export, the table and footnote.
 * [Corpus: ui-style §Live map] [Corpus: product §F37]
 */

import { useState } from 'react';

import { downloadStationsCsv } from '@/utils/liveMapPageCsv';
import {
  LMP_ALL_COLUMNS,
  LMP_EMPTY,
  LMP_EXPORT,
  LMP_FEWER_COLUMNS,
  LMP_FOOTNOTE,
  LMP_NO_MATCH,
  LMP_SHOW_ALL,
  LMP_SHOW_BAD,
  LMP_SHOW_LABEL,
  LMP_SHOW_OLD,
  LMP_SHOW_SPECI,
  LMP_SHOW_TS,
  LMP_SHOW_VIS,
  LMP_SHOW_WIND,
  LMP_STATIONS,
  LMP_STATIONS_LINE,
  LMP_STATIONS_LINE_ONE,
} from '@/utils/liveMapPageCopy';
import { passesShow, type LmpShow } from '@/utils/liveMapPageFilters';
import type { LmpMetric, LmpStation } from '@/utils/liveMapPageMetrics';
import { Button } from '../../ui/button';
import { BetaAccordion, BetaTag } from '../BetaPrimitives';
import { LiveMapStationsTable } from './LiveMapStationsTable';

/** Show choices in design order. */
const SHOW_OPTIONS: readonly [LmpShow, string][] = [
  ['all', LMP_SHOW_ALL],
  ['bad', LMP_SHOW_BAD],
  ['speci', LMP_SHOW_SPECI],
  ['ts', LMP_SHOW_TS],
  ['vis', LMP_SHOW_VIS],
  ['wind', LMP_SHOW_WIND],
  ['old', LMP_SHOW_OLD],
];

/**
 * Props for {@link LiveMapStations}.
 * @example
 * const _ = true;
 */
export interface LiveMapStationsProps {
  /** Stations in view. */
  stations: readonly LmpStation[];
  /** Metric the map is coloured by (for Below target). */
  metric: LmpMetric;
  /** Whether the section is open. */
  open: boolean;
  /** Toggle the section. */
  onToggle: () => void;
  /** Selected station code. */
  selected: string;
  /** Select a station from its row. */
  onPick: (code: string) => void;
}

/**
 * Stations in view section.
 *
 * @param props - See {@link LiveMapStationsProps}
 * @example
 * const _ = true;
 */
export function LiveMapStations({
  stations,
  metric,
  open,
  onToggle,
  selected,
  onPick,
}: LiveMapStationsProps) {
  const [show, setShow] = useState<LmpShow>('all');
  const [all, setAll] = useState(false);
  const shown = stations.filter((station) => passesShow(station, show, metric));
  const count = stations.length;
  const empty = count === 0 ? LMP_EMPTY : LMP_NO_MATCH;
  return (
    <BetaAccordion
      id="map-stations"
      testId="map-stations"
      kicker={LMP_STATIONS}
      edge={open ? 'info' : 'neutral'}
      open={open}
      onToggle={onToggle}
      tag={
        <BetaTag tone="neutral" testId="map-stations-count">
          {count}
        </BetaTag>
      }
      line={
        count === 1
          ? LMP_STATIONS_LINE_ONE
          : LMP_STATIONS_LINE.replace('{n}', String(count))
      }
    >
      <div className="lmp-tools">
        <label htmlFor="map-show">{LMP_SHOW_LABEL}</label>
        <select
          id="map-show"
          className="bp-in"
          value={show}
          data-testid="map-show"
          onChange={(event) => setShow(event.target.value as LmpShow)}
        >
          {SHOW_OPTIONS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <span className="bp-grow" />
        <Button
          type="button"
          variant="outline"
          aria-pressed={all}
          data-testid="map-columns-toggle"
          onClick={() => setAll((value) => !value)}
        >
          {all ? LMP_FEWER_COLUMNS : LMP_ALL_COLUMNS}
        </Button>
        <Button
          type="button"
          variant="ghost"
          data-testid="map-export"
          disabled={shown.length === 0}
          onClick={() => downloadStationsCsv(shown)}
        >
          {LMP_EXPORT}
        </Button>
      </div>
      {shown.length > 0 ? (
        <LiveMapStationsTable
          stations={shown}
          all={all}
          selected={selected}
          onPick={onPick}
        />
      ) : (
        <p className="bp-empty" data-testid="map-empty">
          {empty}
        </p>
      )}
      <p className="bp-foot">{LMP_FOOTNOTE}</p>
    </BetaAccordion>
  );
}
