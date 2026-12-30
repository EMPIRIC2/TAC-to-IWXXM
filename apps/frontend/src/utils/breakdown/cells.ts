/**
 * Where the group cells and the panel go on the Breakdown page.
 * [Corpus: ui-style §Breakdown]
 */
import type { Breakdown, BreakdownGroup } from './types';

/** SIGMET and AIRMET groups with more characters take two columns. */
const WIDE_CHARACTERS = 30;
/** Values with more characters get smaller text. */
const LONG_CHARACTERS = 16;

/**
 * Look of one cell.
 * @example
 * // const cell = { group, isFirst: false, isWide: false, size: 'large' };
 */
export interface BreakdownCell {
  group: BreakdownGroup;
  /** The cell starts a line: the groups after it belong to it. */
  isFirst: boolean;
  isWide: boolean;
  size: 'large' | 'medium' | 'small';
}

/**
 * Cells of a breakdown.
 * @param result - Breakdown of a report
 * @example
 * // cellsOf(breakdown(report))[0].size;
 */
export function cellsOf({ layout, groups }: Breakdown): BreakdownCell[] {
  return groups.map((group, index) => {
    const isWide = layout === 'wide-cells' && group.tac.length > WIDE_CHARACTERS;
    const isLong = group.tac.length > LONG_CHARACTERS;
    return {
      group,
      isFirst: group.level === 0 && groups[index + 1]?.level === 1,
      isWide,
      size: layout === 'lines' || isWide ? 'small' : isLong ? 'medium' : 'large',
    };
  });
}

/**
 * CSS order of the panel on a narrow page, where it opens under the line of
 * the chosen group. Cells have the orders 0, 2, 4, …
 * @param cells - Cells of the report
 * @param layout - Layout of the report
 * @param pick - Chosen group
 * @returns Order after the last cell of that line, or 9999 for a group that is not in the TAC
 * @example
 * // panelOrder(cellsOf(result), result.layout, 0); // 3
 */
export function panelOrder(
  cells: BreakdownCell[],
  layout: Breakdown['layout'],
  pick: number,
): number {
  if (pick >= cells.length) {
    return 9999;
  }
  let line = -1;
  let used = 2;
  const lines = cells.map((cell) => {
    const width = layout === 'lines' || cell.isWide ? 2 : 1;
    if (cell.isFirst || used + width > 2) {
      line += 1;
      used = 0;
    }
    used += width;
    return line;
  });
  return lines.lastIndexOf(lines[pick] as number) * 2 + 1;
}
