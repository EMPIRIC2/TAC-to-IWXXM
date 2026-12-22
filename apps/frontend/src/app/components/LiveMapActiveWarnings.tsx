/**
 * Active warnings strip under the station table. [Corpus: product §F37]
 */

import {
  LIVE_MAP_WARNINGS_EMPTY,
  LIVE_MAP_WARNINGS_SHOW_ALL,
  LIVE_MAP_WARNINGS_TITLE,
  warningsCountText,
  type WarningCard,
} from '@/utils/liveMapActiveWarnings';
import { pinColor } from '@/utils/liveMapPaint';

const SILENT_COLOR = '#6b7280';

/**
 * Props for the warnings strip.
 * @example
 * const _ = true;
 */
export type LiveMapActiveWarningsProps = {
  cards: WarningCard[];
  onShowAll: () => void;
};

/**
 * Warning cards sorted by severity, then end time; silent stations last.
 *
 * @param props.cards - Cards from activeWarningCards() + silentStationCards()
 * @param props.onShowAll - Turns every hazard and advisory layer on
 * @example
 * const _ = true;
 */
export function LiveMapActiveWarnings({
  cards,
  onShowAll,
}: LiveMapActiveWarningsProps) {
  const silent = cards.filter((card) => card.product === 'silent').length;
  return (
    <section
      className="flex flex-col gap-2 rounded-2xl border border-gray-200 bg-white p-3 shadow-sm dark:border-gray-800 dark:bg-gray-950"
      data-testid="live-map-warnings"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
          {LIVE_MAP_WARNINGS_TITLE}
        </h2>
        <span
          className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700 dark:bg-gray-800 dark:text-gray-200"
          data-testid="live-map-warnings-count"
        >
          {warningsCountText(cards.length - silent, silent)}
        </span>
        <button
          type="button"
          className="ml-auto text-xs font-medium text-sky-700 underline dark:text-sky-300"
          data-testid="live-map-warnings-show-all"
          onClick={onShowAll}
        >
          {LIVE_MAP_WARNINGS_SHOW_ALL}
        </button>
      </div>
      {cards.length === 0 ? (
        <p className="text-xs text-gray-500" data-testid="live-map-warnings-empty">
          {LIVE_MAP_WARNINGS_EMPTY}
        </p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((card) => (
            <li
              key={card.id}
              className="flex flex-col gap-1 rounded-lg border border-gray-100 p-2 text-xs dark:border-gray-800"
              data-testid="live-map-warning-card"
              data-product={card.product}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="rounded-full px-2 py-0.5 text-[11px] font-semibold text-white"
                  style={{
                    backgroundColor:
                      card.product === 'silent' ? SILENT_COLOR : pinColor(card.product),
                  }}
                >
                  {card.productLabel}
                </span>
                <span className="font-medium text-gray-900 dark:text-white">
                  {card.title}
                </span>
                {card.validTo ? (
                  <span className="ml-auto text-gray-500">{card.validTo}</span>
                ) : null}
              </div>
              <p className="text-gray-700 dark:text-gray-200">{card.summary}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
