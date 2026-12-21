/**
 * The two tables of "Stations in view": fewer columns (560 px) and all
 * columns (1080 px), with the design's widths, right-aligned numbers and
 * tooltips. [Corpus: ui-style §Tables] [Corpus: product §F37]
 */

import type { ReactNode } from 'react';

import {
  LMP_COL_AGE,
  LMP_COL_CLOUD,
  LMP_COL_LATEST,
  LMP_COL_PCT_UNIT,
  LMP_COL_QNH,
  LMP_COL_QNH_UNIT,
  LMP_COL_STATION,
  LMP_COL_TAF,
  LMP_COL_TEMP,
  LMP_COL_VIS,
  LMP_COL_WEATHER,
  LMP_COL_WIND,
  LMP_METRIC_MT,
  LMP_METRIC_TT,
  LMP_MT_TIP,
  LMP_QNH_TIP,
  LMP_TAF_TIP,
  LMP_TT_TIP,
} from '@/utils/liveMapPageCopy';
import { pctStatus, type LmpStation } from '@/utils/liveMapPageMetrics';
import {
  ageCell,
  cloudCell,
  latestUtc,
  pctCell,
  qnhCell,
  tafCell,
  tempCell,
  visibilityCell,
  weatherCell,
  windCell,
} from '@/utils/liveMapPageRows';
import { BetaMark, BetaTag } from '../BetaPrimitives';
import { BetaTip } from '../BetaTip';

/** One column: heading, width, number alignment and cell. */
interface Column {
  /** Key. */
  key: string;
  /** Heading content. */
  head: ReactNode;
  /** Width in percent. */
  width: string;
  /** Right-aligned number. */
  n?: boolean;
  /** Cell content. */
  cell: (station: LmpStation) => ReactNode;
}

/**
 * Timeliness cell: bold on target, a ▼ tag below target, blank when none.
 *
 * @param props.value - Percent or null
 */
function PctCell({ value }: { value: number | null }) {
  const status = pctStatus(value);
  if (status === 'ok') {
    return (
      <span className="bp-fg-ok" style={{ fontWeight: 600 }}>
        {pctCell(value)}
      </span>
    );
  }
  if (status === 'bad') {
    return (
      <BetaTag tone="bad">
        <BetaMark mark="▼">{pctCell(value)}</BetaMark>
      </BetaTag>
    );
  }
  return null;
}

const latest = (station: LmpStation) => (
  <span className="bp-mono">{latestUtc(station.row)}</span>
);
const age = (station: LmpStation) => ageCell(station.row);
const weather = (station: LmpStation) => weatherCell(station.row.decoded);
const wind = (station: LmpStation) => windCell(station.row.decoded);
const vis = (station: LmpStation) => visibilityCell(station.row.decoded);

const FEW: Column[] = [
  { key: 'latest', head: LMP_COL_LATEST, width: '16%', cell: latest },
  { key: 'age', head: LMP_COL_AGE, width: '12%', n: true, cell: age },
  { key: 'wx', head: LMP_COL_WEATHER, width: '14%', cell: weather },
  { key: 'wind', head: LMP_COL_WIND, width: '14%', n: true, cell: wind },
  { key: 'vis', head: LMP_COL_VIS, width: '16%', n: true, cell: vis },
];

const ALL: Column[] = [
  { key: 'latest', head: LMP_COL_LATEST, width: '8%', cell: latest },
  { key: 'age', head: LMP_COL_AGE, width: '6%', n: true, cell: age },
  { key: 'wx', head: LMP_COL_WEATHER, width: '8%', cell: weather },
  {
    key: 'cloud',
    head: LMP_COL_CLOUD,
    width: '14%',
    cell: (station) => cloudCell(station.row.decoded),
  },
  {
    key: 'temp',
    head: LMP_COL_TEMP,
    width: '8%',
    n: true,
    cell: (station) => tempCell(station.row.decoded),
  },
  {
    key: 'qnh',
    head: (
      <>
        <BetaTip tip={LMP_QNH_TIP}>{LMP_COL_QNH}</BetaTip> {LMP_COL_QNH_UNIT}
      </>
    ),
    width: '6%',
    n: true,
    cell: (station) => qnhCell(station.row.decoded),
  },
  { key: 'wind', head: LMP_COL_WIND, width: '8%', n: true, cell: wind },
  { key: 'vis', head: LMP_COL_VIS, width: '8%', n: true, cell: vis },
  {
    key: 'taf',
    head: <BetaTip tip={LMP_TAF_TIP}>{LMP_COL_TAF}</BetaTip>,
    width: '6%',
    cell: (station) => tafCell(station.row),
  },
  {
    key: 'mt',
    head: (
      <>
        <BetaTip tip={LMP_MT_TIP}>{LMP_METRIC_MT}</BetaTip> {LMP_COL_PCT_UNIT}
      </>
    ),
    width: '7.5%',
    n: true,
    cell: (station) => <PctCell value={station.health?.mt ?? null} />,
  },
  {
    key: 'tt',
    head: (
      <>
        <BetaTip tip={LMP_TT_TIP}>{LMP_METRIC_TT}</BetaTip> {LMP_COL_PCT_UNIT}
      </>
    ),
    width: '7.5%',
    n: true,
    cell: (station) => <PctCell value={station.health?.tt ?? null} />,
  },
];

/**
 * Props for {@link LiveMapStationsTable}.
 * @example
 * const _ = true;
 */
export interface LiveMapStationsTableProps {
  /** Rows. */
  stations: readonly LmpStation[];
  /** Show every column. */
  all: boolean;
  /** Selected station code. */
  selected: string;
  /** Select a station. */
  onPick: (code: string) => void;
}

/**
 * Stations table.
 *
 * @param props.stations - Rows
 * @param props.all - Show every column
 * @param props.selected - Selected station code
 * @param props.onPick - Select a station
 * @example
 * const _ = true;
 */
export function LiveMapStationsTable({
  stations,
  all,
  selected,
  onPick,
}: LiveMapStationsTableProps) {
  const columns = all ? ALL : FEW;
  return (
    <div className="bp-scroll">
      <table
        className="bp-t"
        style={{ minWidth: `calc(${all ? 1080 : 560} * var(--px))` }}
        data-testid={all ? 'map-table-all' : 'map-table-few'}
      >
        <thead>
          <tr>
            <th scope="col" style={{ width: all ? '13%' : '28%' }}>
              {LMP_COL_STATION}
            </th>
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={column.n ? 'bp-n' : undefined}
                style={{ width: column.width }}
              >
                {column.head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {stations.map((station) => (
            <tr
              key={station.code}
              className={station.code === selected ? 'bp-row-sel' : undefined}
              data-testid={`map-row-${station.code}`}
            >
              <th scope="row">
                <button
                  type="button"
                  className="bp-stb"
                  aria-pressed={station.code === selected}
                  style={{
                    minHeight: 'calc(44 * var(--px))',
                    marginBlock: 'calc(-10 * var(--px))',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                  }}
                  onClick={() => onPick(station.code)}
                  data-testid={`map-pick-${station.code}`}
                >
                  <span className="bp-stid">{station.code}</span>
                  <span className="bp-sub">{station.name}</span>
                </button>
              </th>
              {columns.map((column) => (
                <td key={column.key} className={column.n ? 'bp-n' : undefined}>
                  {column.cell(station)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
