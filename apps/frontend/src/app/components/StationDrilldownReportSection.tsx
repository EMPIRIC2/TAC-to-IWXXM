/**
 * Latest METAR / TAF mono block with inline lint and validation ticks.
 * [Corpus: product §F37/F10]
 */

import type { LiveReport } from '@/models/liveMap';
import { reportTicks } from '@/utils/liveMapStationCard';
import { formatObservedAt, LIVE_MAP_SEND_TO_CONVERTER } from '@/utils/liveMap';
import {
  LIVE_MAP_DRILL_DECODE,
  LIVE_MAP_DRILL_EMPTY,
} from '@/utils/liveMapStationDrilldown';

/**
 * One METAR / TAF section: stamp, ticks, mono TAC, decode and send links.
 *
 * @param props.title - Section heading
 * @param props.testId - Section test id prefix
 * @param props.report - Cached report, or null
 * @param props.decodeOpen - Whether this section drives the decoder
 * @param props.onDecode - Opens the decoder on this report
 * @param props.onLoad - Send TAC to Convert
 * @example
 * const _ = true;
 */
export function StationDrilldownReportSection({
  title,
  testId,
  report,
  decodeOpen,
  onDecode,
  onLoad,
}: {
  title: string;
  testId: string;
  report: LiveReport | null;
  decodeOpen: boolean;
  onDecode: () => void;
  onLoad?: (tac: string) => void;
}) {
  return (
    <section data-testid={testId}>
      <div className="flex flex-wrap items-baseline gap-2">
        <h4 className="text-xs font-semibold tracking-wide text-gray-500 uppercase">
          {title}
        </h4>
        {report?.observed_at ? (
          <span className="text-xs text-gray-600">
            {formatObservedAt(report.observed_at)}
          </span>
        ) : null}
        {report
          ? reportTicks(report).map((tick) => (
              <span
                key={tick.id}
                className={`text-[11px] font-medium ${tick.ok ? 'text-emerald-700' : 'text-amber-800'}`}
                data-testid={`${testId}-tick-${tick.id}`}
              >
                {tick.text}
              </span>
            ))
          : null}
      </div>
      {!report ? (
        <p className="mt-1 text-xs text-gray-600">{LIVE_MAP_DRILL_EMPTY}</p>
      ) : (
        <>
          <pre
            className="mt-1 max-h-24 overflow-y-auto whitespace-pre-wrap rounded-md bg-gray-50 p-2 font-mono text-xs dark:bg-gray-900"
            data-testid={`${testId}-tac`}
          >
            {report.tac}
          </pre>
          <div className="mt-1 flex flex-wrap gap-2">
            <button
              type="button"
              className={`text-xs font-medium underline ${decodeOpen ? 'text-gray-900' : ''}`}
              data-testid={`${testId}-decode`}
              onClick={(event) => {
                event.stopPropagation();
                onDecode();
              }}
            >
              {LIVE_MAP_DRILL_DECODE}
            </button>
            <button
              type="button"
              className="text-xs font-medium underline"
              data-testid={`${testId}-send`}
              onClick={(event) => {
                event.stopPropagation();
                onLoad?.(report.tac);
              }}
            >
              {LIVE_MAP_SEND_TO_CONVERTER}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
