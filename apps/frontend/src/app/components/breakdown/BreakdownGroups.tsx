/**
 * Groups view: one cell per TAC group, chips for the rest of the file, and
 * the panel of the chosen group.
 * [Corpus: ui-style §Breakdown] [Corpus: fr FR-108]
 */
import { useMemo, useState } from 'react';

import { cellsOf, panelOrder, type BreakdownCell } from '@/utils/breakdown/cells';
import type { Breakdown } from '@/utils/breakdown/types';
import { BREAKDOWN_COPY } from '@/utils/breakdownCopy';
import { BreakdownPanel } from './BreakdownPanel';

/** Cell of one TAC group. */
function Cell({
  cell,
  order,
  isChosen,
  onPick,
}: {
  cell: BreakdownCell;
  order: number;
  isChosen: boolean;
  onPick: () => void;
}) {
  const { group } = cell;
  const classes = [
    'bd-cell',
    `bd-cell--${cell.size}`,
    cell.isFirst ? 'bd-cell--first' : '',
    cell.isWide ? 'bd-cell--wide' : '',
  ].join(' ');
  return (
    <button
      type="button"
      className={classes}
      style={{ order }}
      aria-pressed={isChosen}
      onClick={onPick}
      data-testid="breakdown-cell"
    >
      {group.label ? <span className="bd-cell__label">{group.label}</span> : null}
      <span className="bd-cell__value">{group.value}</span>
      <span className="bd-cell__words">{group.words}</span>
    </button>
  );
}

/**
 * Groups view of a breakdown.
 * @example
 * // <BreakdownGroups xml={xml} result={result} />
 */
export function BreakdownGroups({ xml, result }: { xml: string; result: Breakdown }) {
  const [pick, setPick] = useState(0);
  const cells = useMemo(() => cellsOf(result), [result]);
  const { layout, groups, extras } = result;
  const all = [...groups, ...extras];
  const chosen = all[pick];
  return (
    <div className={`bd-cells bd-cells--${layout}`} data-testid="breakdown-groups">
      {cells.map((cell, index) => (
        <Cell
          key={`${index}-${cell.group.tac}`}
          cell={cell}
          order={index * 2}
          isChosen={index === pick}
          onPick={() => setPick(index)}
        />
      ))}
      {extras.length ? (
        <div
          className="bd-extras"
          role="group"
          aria-label={BREAKDOWN_COPY.notInTacGroup}
        >
          <span className="bd-extras__label">{BREAKDOWN_COPY.notInTac}</span>
          {extras.map((group, index) => (
            <button
              key={group.tac}
              type="button"
              className="bd-chip"
              aria-pressed={pick === groups.length + index}
              onClick={() => setPick(groups.length + index)}
              data-testid="breakdown-chip"
            >
              {group.tac}
            </button>
          ))}
        </div>
      ) : null}
      {chosen ? (
        <BreakdownPanel
          xml={xml}
          group={chosen}
          index={pick}
          groupCount={groups.length}
          total={all.length}
          order={panelOrder(cells, layout, pick)}
          onPick={setPick}
        />
      ) : null}
    </div>
  );
}
