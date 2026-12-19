/**
 * Element ids and inline styles shared by the Station health parts: focus
 * targets, the selection line, table scroll boxes and 44px hit areas.
 * [Corpus: ui-style §Tables] [Corpus: ui-style §Accessibility]
 */

/**
 * Id of the Filters panel (the Filters button controls it).
 * @example
 * const _ = true;
 */
export const HEALTH_FILTERS_ID = 'health-filters-panel';

/**
 * Id of the compare heading, focused when the compare section opens.
 * @example
 * const _ = true;
 */
export const HEALTH_COMPARE_HEADING_ID = 'health-cmp-h';

/**
 * Id of the stations panel, focused after "Show the N".
 * @example
 * const _ = true;
 */
export const HEALTH_STATIONS_ID = 'health-stations-panel';

/**
 * Most stations that can be ticked to compare.
 * @example
 * const _ = true;
 */
export const MAX_SELECTED = 4;

/**
 * Id of the selection line ("4 selected (most allowed)").
 * @example
 * const _ = true;
 */
export const HEALTH_SEL_TEXT_ID = 'health-sel-text';

/**
 * Station button: 44px hit area through padding with the same negative
 * margin, so the row keeps the design's height; long names wrap.
 * @example
 * const _ = true;
 */
export const STATION_HIT_STYLE = {
  minHeight: '44px',
  paddingBlock: 'calc(4 * var(--px))',
  marginBlock: 'calc(-4 * var(--px))',
  boxSizing: 'border-box',
  overflowWrap: 'anywhere',
} as const;

/**
 * Style of a table's scroll box. `position: relative` keeps the header
 * tooltips' screen-reader text (absolutely placed) inside the box, so a
 * wide table scrolls inside the box and the page never scrolls sideways.
 * @example
 * const _ = true;
 */
export const SCROLL_STYLE = { position: 'relative', minWidth: 0 } as const;

/**
 * Hit area of a header sort button: 44px tall through padding, with the
 * same negative margin so the header row keeps the design's height.
 * @example
 * const _ = true;
 */
export const SORT_HIT_STYLE = {
  paddingBlock: 'calc(14 * var(--px))',
  marginBlock: 'calc(-14 * var(--px))',
  minHeight: '44px',
  boxSizing: 'border-box',
} as const;

/**
 * Let long unbroken text (station names, incident text) wrap inside its
 * box instead of pushing the drawer or the page wider.
 * @example
 * const _ = true;
 */
export const WRAP_STYLE = { minWidth: 0, overflowWrap: 'anywhere' } as const;
