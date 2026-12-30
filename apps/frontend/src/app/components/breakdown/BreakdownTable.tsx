/**
 * Table view: every group on one line, to print or to download.
 * [Corpus: ui-style §Breakdown] [Corpus: fr FR-108]
 */
import { useMemo } from 'react';

import type { WorkReport } from '@/models/workReport';
import {
  breakdownCsv,
  breakdownRows,
  csvFileName,
  type BreakdownRow,
} from '@/utils/breakdown/table';
import type { Breakdown } from '@/utils/breakdown/types';
import { BREAKDOWN_COPY } from '@/utils/breakdownCopy';
import { downloadBlob } from '@/utils/api';

/** One table row. */
function Row({ row }: { row: BreakdownRow }) {
  const { group, excerpts, isExtra } = row;
  const classes = [
    'bd-row__tac',
    group.level ? 'bd-row__tac--inner' : '',
    isExtra ? '' : 'wp-mono',
  ].join(' ');
  return (
    <div className="bd-row" role="row" data-testid="breakdown-row">
      <span role="cell" className={classes}>
        {group.tac}
      </span>
      <span role="cell">{group.words}</span>
      <span role="cell" className="bd-row__xml wp-mono">
        {excerpts.length ? (
          excerpts.map((text, index) => <span key={`${index}-${text}`}>{text}</span>)
        ) : (
          <span className="bd-row__none">{BREAKDOWN_COPY.notWritten}</span>
        )}
      </span>
    </div>
  );
}

/**
 * Table view of a breakdown.
 * @example
 * // <BreakdownTable report={report} result={result} />
 */
export function BreakdownTable({
  report,
  result,
}: {
  report: WorkReport;
  result: Breakdown;
}) {
  const rows = useMemo(() => breakdownRows(report, result), [report, result]);
  const download = () =>
    downloadBlob(
      new Blob([breakdownCsv(rows)], { type: 'text/csv;charset=utf-8' }),
      csvFileName(report),
    );
  return (
    <>
      <div className="bd-tools">
        <button type="button" className="wp-btn" onClick={() => window.print()}>
          {BREAKDOWN_COPY.print}
        </button>
        <button type="button" className="wp-btn" onClick={download}>
          {BREAKDOWN_COPY.downloadCsv}
        </button>
      </div>
      <div
        className="wp-panel"
        role="table"
        aria-label={BREAKDOWN_COPY.title}
        data-testid="breakdown-table"
      >
        <div className="bd-row bd-row--head" role="row">
          <span role="columnheader">{BREAKDOWN_COPY.tac}</span>
          <span role="columnheader">{BREAKDOWN_COPY.decoded}</span>
          <span role="columnheader">{BREAKDOWN_COPY.iwxxm}</span>
        </div>
        {rows.map((row, index) => (
          <Row key={`${index}-${row.group.tac}`} row={row} />
        ))}
      </div>
    </>
  );
}
