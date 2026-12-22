/**
 * Interactive METAR token strip — links raw report text to decode rows (F9).
 */

import type { ReactNode } from 'react';
import type { DecodeSegmentLike } from '@/utils/groupDecodeSegments';

/**
 * Type `MetarTokenStripProps`.
 * @example
 * const _ = true;
 */
type MetarTokenStripProps = {
  reportText: string;
  segments: DecodeSegmentLike[];
  selectedStart?: number;
  selectedEnd?: number;
  onSelect?: (target: { start: number; end: number; code: string }) => void;
};

/**
 * Whether a segment overlaps the current selection range.
 *
 * @param seg - Decode segment offsets
 * @param selectedStart - Selection start or undefined
 * @param selectedEnd - Selection end or undefined
 */
function segmentIsSelected(
  seg: DecodeSegmentLike,
  selectedStart?: number,
  selectedEnd?: number,
): boolean {
  return (
    selectedStart != null &&
    selectedEnd != null &&
    selectedStart < seg.end &&
    selectedEnd > seg.start
  );
}

/**
 * Build interactive token nodes for the report string.
 *
 * @param text - Trimmed report text
 * @param segments - Sorted decode segments
 * @param selectedStart - Selection start
 * @param selectedEnd - Selection end
 * @param onSelect - Token click handler
 */
function buildTokenParts(
  text: string,
  segments: DecodeSegmentLike[],
  selectedStart: number | undefined,
  selectedEnd: number | undefined,
  onSelect: MetarTokenStripProps['onSelect'],
): ReactNode[] {
  const parts: ReactNode[] = [];
  let cursor = 0;

  for (const seg of segments) {
    if (seg.start > cursor) {
      parts.push(
        <span key={`gap-${cursor}`} className="text-slate-500">
          {text.slice(cursor, seg.start)}
        </span>,
      );
    }
    const slice = text.slice(seg.start, seg.end);
    if (!slice) {
      continue;
    }
    const selected = segmentIsSelected(seg, selectedStart, selectedEnd);
    parts.push(
      <button
        key={`tok-${seg.start}-${seg.end}`}
        type="button"
        data-start={seg.start}
        data-end={seg.end}
        data-testid="metar-token-chip"
        aria-pressed={selected}
        className={`rounded px-0.5 font-mono text-sky-900 underline decoration-dotted underline-offset-2 hover:bg-sky-100 dark:text-sky-100 dark:hover:bg-sky-950/60 ${
          selected
            ? 'bg-sky-200 ring-1 ring-sky-700 dark:bg-sky-900 dark:ring-sky-300'
            : ''
        }`}
        onClick={() => onSelect?.({ start: seg.start, end: seg.end, code: seg.code })}
        title={seg.explanation}
      >
        {slice}
      </button>,
    );
    cursor = Math.max(cursor, seg.end);
  }

  if (cursor < text.length) {
    parts.push(
      <span key={`tail-${cursor}`} className="text-slate-500">
        {text.slice(cursor)}
      </span>,
    );
  }

  return parts;
}

/**
 * Render the report with per-segment hover/press targets aligned to decode offsets.
 *
 * @param props.reportText - Full TAC report
 * @param props.segments - Atomic segments with start/end
 * @example
 * const _ = true;
 */
export function MetarTokenStrip({
  reportText,
  segments,
  selectedStart,
  selectedEnd,
  onSelect,
}: MetarTokenStripProps) {
  const text = reportText.trim();
  if (!text || segments.length === 0) {
    return null;
  }

  const sorted = [...segments].sort((a, b) => a.start - b.start);
  const parts = buildTokenParts(text, sorted, selectedStart, selectedEnd, onSelect);

  return (
    <div
      className="mb-3 rounded-md border border-slate-200 bg-slate-50 px-2 py-2 text-sm leading-relaxed dark:border-slate-600 dark:bg-slate-900/30"
      data-testid="metar-token-strip"
    >
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        Report tokens
      </p>
      <p className="break-all font-mono">{parts}</p>
      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
        Select a token to highlight its plain-language row.
      </p>
    </div>
  );
}
