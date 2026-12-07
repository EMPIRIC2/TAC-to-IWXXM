/**
 * Collapsible Code | Explanation decode panel (UJ-015 / #702).
 */

import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import {
  isMetarFamilyProduct,
  metarMetricsFromSegments,
} from '../../utils/metarDecodeMetrics';
import { groupDecodeSegments } from '../../utils/groupDecodeSegments';
import { LiveDecodeCurrentTime } from './LiveDecodeCurrentTime';
import { MetarDecodeCharts } from './MetarDecodeCharts';
import { MetarTokenStrip } from './MetarTokenStrip';

/**
 * Type `DecodeSegmentView`.
 * @example
 * const _ = true;
 */
export interface DecodeSegmentView {
  start: number;
  end: number;
  code: string;
  explanation: string;
}

/**
 * Type `DecodeResidualView`.
 * @example
 * const _ = true;
 */
export interface DecodeResidualView {
  start: number;
  end: number;
  text: string;
}

/**
 * Type `DecodePanelProps`.
 * @example
 * const _ = true;
 */
export interface DecodePanelProps {
  segments: DecodeSegmentView[];
  residuals: DecodeResidualView[];
  /** Deterministic plain-language paragraph from decode-tac (F9). */
  summary?: string;
  product?: string;
  loading?: boolean;
  error?: string | null;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Keep the reading visible. The live Convert screen uses this. */
  pinned?: boolean;
  /** Decoding profile that produced these rows. */
  decodingProfile?: string;
  selectedStart?: number;
  selectedEnd?: number;
  onSelect?: (target: { start: number; end: number; code: string }) => void;
  /**
   * Detailed includes the plain-language summary. Compact keeps Code |
   * Explanation rows but omits the summary block (tighter for small panes).
   */
  density?: 'detailed' | 'compact';
  /** Raw report text for METAR token strip (optional). */
  reportText?: string;
}

/**
 * Renders ordered decode segments and explicit residuals.
 *
 * @param props.segments - Annotated TAC spans
 * @param props.residuals - Undecoded spans (G4)
 * @param props.summary - Optional plain-language report summary (F9)
 * @example
 * const _ = true;
 */
export function DecodePanel({
  segments,
  residuals,
  summary = '',
  product,
  loading = false,
  error = null,
  defaultOpen = false,
  onOpenChange,
  pinned = false,
  decodingProfile,
  selectedStart,
  selectedEnd,
  onSelect,
  density = 'detailed',
  reportText = '',
}: DecodePanelProps) {
  const [open, setOpen] = useState(defaultOpen);
  const shown = pinned || open;
  const metarFamily = isMetarFamilyProduct(product);
  const displaySegments = useMemo(
    () => (metarFamily ? segments : groupDecodeSegments(segments)),
    [metarFamily, segments],
  );
  const metarMetrics = useMemo(
    () => (metarFamily ? metarMetricsFromSegments(segments) : []),
    [metarFamily, segments],
  );

  const toggle = () => {
    setOpen((prev) => {
      const next = !prev;
      onOpenChange?.(next);
      return next;
    });
  };

  return (
    <section
      className={
        pinned
          ? 'flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-md border border-gray-200 dark:border-gray-700'
          : 'mt-3 rounded-md border border-gray-200 dark:border-gray-700'
      }
      aria-label="TAC decode panel"
      data-testid="decode-panel"
    >
      {pinned ? (
        <div className="px-3 py-2" data-testid="live-decode-heading">
          <h3 className="text-sm font-medium text-gray-900 dark:text-white">
            {product ? `Live decode (${product})` : 'Live decode'}
          </h3>
          <LiveDecodeCurrentTime />
        </div>
      ) : (
        <button
          type="button"
          className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium text-gray-900 dark:text-white"
          aria-expanded={open}
          onClick={toggle}
        >
          {open ? (
            <ChevronDown className="h-4 w-4 shrink-0" aria-hidden />
          ) : (
            <ChevronRight className="h-4 w-4 shrink-0" aria-hidden />
          )}
          Decode
          {product ? (
            <span className="ml-1 font-normal text-gray-500 dark:text-gray-400">
              ({product})
            </span>
          ) : null}
        </button>
      )}

      {shown ? (
        <div
          className={
            pinned
              ? 'min-h-0 flex-1 overflow-auto border-t border-gray-200 px-3 py-3 dark:border-gray-700'
              : 'border-t border-gray-200 px-3 py-3 dark:border-gray-700'
          }
        >
          {loading ? (
            <p className="text-sm text-gray-500" role="status">
              Decoding…
            </p>
          ) : null}
          {error ? (
            <p className="text-sm text-red-600 dark:text-red-400" role="alert">
              {error}
            </p>
          ) : null}
          {!loading && !error ? (
            <>
              {decodingProfile ? (
                <p
                  className="mb-2 text-xs text-gray-600 dark:text-gray-300"
                  data-testid="decode-profile-label"
                >
                  Decoding profile: {decodingProfile}
                </p>
              ) : null}
              {density === 'detailed' && summary.trim() ? (
                <div
                  className="mb-3 rounded-md bg-sky-50 px-3 py-2 text-sm text-sky-950 dark:bg-sky-950/40 dark:text-sky-100"
                  data-testid="decode-plain-language"
                >
                  <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-sky-800 dark:text-sky-200">
                    Plain language
                  </h3>
                  <p>{summary}</p>
                </div>
              ) : null}
              {metarFamily && density === 'detailed' ? (
                <MetarDecodeCharts metrics={metarMetrics} />
              ) : null}
              {metarFamily && density === 'detailed' ? (
                <MetarTokenStrip
                  reportText={reportText}
                  segments={segments}
                  selectedStart={selectedStart}
                  selectedEnd={selectedEnd}
                  onSelect={onSelect}
                />
              ) : null}
              <div
                className={`mb-2 grid gap-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 ${
                  metarFamily
                    ? 'grid-cols-[auto_minmax(0,1fr)_minmax(0,1.4fr)]'
                    : 'grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]'
                }`}
              >
                {metarFamily ? <div aria-hidden>#</div> : null}
                <div>Code</div>
                <div>Explanation</div>
              </div>
              {segments.length === 0 && residuals.length === 0 ? (
                <p className="text-sm text-gray-500">No decode segments yet.</p>
              ) : (
                <ul
                  className={density === 'compact' ? 'space-y-0.5' : 'space-y-1'}
                  data-testid="decode-segments"
                >
                  {displaySegments.map((seg, index) => {
                    const selected =
                      selectedStart != null &&
                      selectedEnd != null &&
                      selectedStart < seg.end &&
                      selectedEnd > seg.start;
                    return (
                      <li
                        key={`seg-${seg.start}-${seg.end}-${seg.code}`}
                        data-start={seg.start}
                        data-end={seg.end}
                        data-testid={
                          metarFamily ? 'decode-token-row' : 'decode-phrase-row'
                        }
                      >
                        <button
                          type="button"
                          aria-pressed={selected}
                          className={`grid w-full gap-2 rounded px-1 text-left text-sm hover:bg-gray-50 dark:hover:bg-gray-800/80 ${
                            metarFamily
                              ? 'grid-cols-[auto_minmax(0,1fr)_minmax(0,1.4fr)]'
                              : 'grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]'
                          } ${density === 'compact' ? 'py-0.5' : 'py-1'} ${
                            selected
                              ? 'bg-sky-100 ring-1 ring-sky-700 dark:bg-sky-950 dark:ring-sky-300'
                              : ''
                          }`}
                          onClick={() =>
                            onSelect?.({
                              start: seg.start,
                              end: seg.end,
                              code: seg.code,
                            })
                          }
                        >
                          {metarFamily ? (
                            <span className="tabular-nums text-gray-400">
                              {index + 1}.
                            </span>
                          ) : null}
                          <code className="truncate font-mono text-gray-900 dark:text-gray-100">
                            {seg.code}
                          </code>
                          <span className="text-gray-700 dark:text-gray-300">
                            {seg.explanation}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              {residuals.length > 0 ? (
                <div className="mt-3" data-testid="decode-residuals">
                  <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                    Residuals
                  </h3>
                  <ul className="space-y-1">
                    {residuals.map((r) => {
                      const selected =
                        selectedStart === r.start && selectedEnd === r.end;
                      return (
                        <li key={`res-${r.start}-${r.end}`}>
                          <button
                            type="button"
                            aria-pressed={selected}
                            data-start={r.start}
                            data-end={r.end}
                            className={`w-full rounded px-2 py-1 text-left font-mono text-xs ${
                              selected
                                ? 'bg-sky-100 text-sky-950 ring-1 ring-sky-700 dark:bg-sky-950 dark:text-sky-100 dark:ring-sky-300'
                                : 'bg-amber-50 text-amber-950 dark:bg-amber-950/40 dark:text-amber-100'
                            }`}
                            onClick={() =>
                              onSelect?.({
                                start: r.start,
                                end: r.end,
                                code: r.text,
                              })
                            }
                          >
                            <span className="mr-2 font-sans font-semibold">Error</span>
                            {r.text}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
