/**
 * "Stations in view" table under the live map canvas.
 * [Corpus: product §F37] [Corpus: ui-style]
 *
 * Header and rows share one CSS grid template; the box scrolls sideways.
 * A row click opens that station's drill-down card on the map.
 */

import { useMemo, useState } from 'react';
import { gradeChipColor } from '@/utils/liveMapHealthGrade';
import type { StationRow } from '@/utils/liveMapStationRows';
import {
  GRADE_COLUMN_INDEX,
  LIVE_MAP_TABLE_DEFAULT_FILTERS,
  LIVE_MAP_TABLE_EMPTY,
  LIVE_MAP_TABLE_NO_MATCH,
  LIVE_MAP_TABLE_ZOOM_IN,
  drawnTableRows,
  filterStationRows,
  rowCells,
  sortStationRows,
  tableColumns,
  tableGridTemplate,
  type StationTableFilters,
  type StationTableSort,
} from '@/utils/liveMapStationTable';
import { LiveMapStationTableHeader } from './LiveMapStationTableHeader';

/**
 * Empty-state text: no stations at all, or none after filters.
 *
 * @param total - Rows before filters
 * @returns Empty-state copy
 */
function emptyText(total: number): string {
  return total === 0 ? LIVE_MAP_TABLE_EMPTY : LIVE_MAP_TABLE_NO_MATCH;
}

/**
 * Props for the table.
 * @example
 * const _ = true;
 */
export type LiveMapStationTableProps = {
  rows: StationRow[];
  overlayOn: boolean;
  onOverlay: (next: boolean) => void;
  overlayLoading?: boolean;
  overlayError?: boolean;
  onRowClick?: (icao: string) => void;
  /** True while the map shows region chips; rows then need a Find term. */
  clustered?: boolean;
};

/**
 * One table row; click or Enter opens the station on the map.
 *
 * @param props.row - Station row
 * @param props.overlayOn - Whether the Grade column shows
 * @param props.template - Grid template
 * @param props.columns - Column labels (row keys)
 * @param props.onOpen - Row click handler
 */
function StationTableRow({
  row,
  overlayOn,
  template,
  columns,
  onOpen,
}: {
  row: StationRow;
  overlayOn: boolean;
  template: string;
  columns: string[];
  onOpen?: (icao: string) => void;
}) {
  const cells = rowCells(row, overlayOn);
  const gradeIndex = overlayOn ? GRADE_COLUMN_INDEX : -1;
  const ageIndex = overlayOn ? 10 : 9;
  return (
    <div
      role="row"
      tabIndex={0}
      className="grid cursor-pointer items-center gap-x-3 border-t border-gray-100 px-2 py-1.5 text-xs text-gray-800 hover:bg-gray-50 focus:bg-sky-50 focus:outline-none dark:border-gray-800 dark:text-gray-100 dark:hover:bg-gray-900"
      style={{ gridTemplateColumns: template }}
      data-testid={`live-map-station-row-${row.icao}`}
      onClick={() => onOpen?.(row.icao)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen?.(row.icao);
        }
      }}
    >
      {cells.map((cell, index) => (
        <span
          key={columns[index]}
          role="cell"
          className={`truncate ${index === 0 ? 'font-semibold' : ''} ${
            index === ageIndex && row.age.stale ? 'font-bold text-red-600' : ''
          }`}
          title={cell}
          data-testid={
            index === gradeIndex ? `live-map-station-grade-${row.icao}` : undefined
          }
        >
          {index === gradeIndex ? (
            <span
              aria-hidden="true"
              className="mr-1 inline-block h-2 w-2 rounded-full align-middle"
              style={{ backgroundColor: gradeChipColor(row.grade).bg }}
            />
          ) : null}
          {cell}
        </span>
      ))}
    </div>
  );
}

/**
 * Stations-in-view table with header controls.
 *
 * @param props - Rows, overlay state and row click handler
 * @example
 * const _ = true;
 */
export function LiveMapStationTable({
  rows,
  overlayOn,
  onOverlay,
  overlayLoading = false,
  overlayError = false,
  onRowClick,
  clustered = false,
}: LiveMapStationTableProps) {
  const [filters, setFilters] = useState<StationTableFilters>(
    LIVE_MAP_TABLE_DEFAULT_FILTERS,
  );
  const [sort, setSort] = useState<StationTableSort>('newest');
  const effectiveSort: StationTableSort =
    sort === 'health' && !overlayOn ? 'newest' : sort;
  const matched = useMemo(
    () => sortStationRows(filterStationRows(rows, filters), effectiveSort),
    [rows, filters, effectiveSort],
  );
  const { shown, capNote, needsZoom } = drawnTableRows(
    matched,
    clustered,
    filters.find,
  );
  const template = tableGridTemplate(overlayOn);
  const columns = tableColumns(overlayOn);
  return (
    <section
      className="flex flex-col gap-2 rounded-2xl border border-gray-200 bg-white p-3 shadow-sm dark:border-gray-800 dark:bg-gray-950"
      data-testid="live-map-station-table"
    >
      <LiveMapStationTableHeader
        shown={matched.length}
        total={rows.length}
        filters={filters}
        onFilters={setFilters}
        sort={effectiveSort}
        onSort={setSort}
        overlayOn={overlayOn}
        onOverlay={onOverlay}
        overlayLoading={overlayLoading}
        overlayError={overlayError}
      />
      <div
        className="max-h-[32rem] overflow-x-auto overflow-y-auto"
        data-testid="live-map-station-table-scroll"
      >
        <div role="table" className="min-w-max" aria-label="Stations in view">
          <div
            role="row"
            className="grid gap-x-3 px-2 py-1 text-[11px] font-semibold tracking-wide text-gray-400 uppercase"
            style={{ gridTemplateColumns: template }}
            data-testid="live-map-station-table-columns"
          >
            {columns.map((column) => (
              <span
                key={column}
                role="columnheader"
                className="truncate"
                title={column}
              >
                {column}
              </span>
            ))}
          </div>
          {shown.map((row) => (
            <StationTableRow
              key={row.icao}
              row={row}
              overlayOn={overlayOn}
              template={template}
              columns={columns}
              onOpen={onRowClick}
            />
          ))}
        </div>
      </div>
      {needsZoom ? (
        <p className="px-2 text-xs text-gray-500" data-testid="live-map-table-zoom-in">
          {LIVE_MAP_TABLE_ZOOM_IN}
        </p>
      ) : null}
      {capNote ? (
        <p className="px-2 text-xs text-gray-500" data-testid="live-map-table-capped">
          {capNote}
        </p>
      ) : null}
      {shown.length === 0 && !needsZoom ? (
        <p className="px-2 text-xs text-gray-500" data-testid="live-map-table-empty">
          {emptyText(rows.length)}
        </p>
      ) : null}
    </section>
  );
}
