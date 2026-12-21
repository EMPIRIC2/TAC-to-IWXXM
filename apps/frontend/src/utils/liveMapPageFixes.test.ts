/**
 * Live map helpers added for the review findings: crowded markers (L5),
 * the address bar (L8), the Live feed link (View reports), compact marker
 * markup, and the CSS of the map box, region chip and Colour by row
 * (M6, M7, L2) with the chip contrast in all four themes.
 * [Corpus: tests] [Corpus: ui-style §Live map]
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { crowdedCodes, LMP_CROWD_PX } from '@/utils/liveMapPageCrowd';
import { markerHtml } from '@/utils/liveMapPageMarkers';
import type { LmpStation } from '@/utils/liveMapPageMetrics';
import { feedSearch, replaceStationParam } from '@/utils/liveMapPageUrl';

// Vitest runs from apps/frontend.
const mapCss = readFileSync(
  resolve(process.cwd(), 'src/app/components/beta/map/live-map-page.css'),
  'utf8',
);
const themeCss = readFileSync(resolve(process.cwd(), 'src/styles/theme.css'), 'utf8');

/**
 * One CSS rule body.
 *
 * @param css - Style sheet text
 * @param selector - Exact selector
 * @returns Declarations
 */
function rule(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  expect(start).toBeGreaterThanOrEqual(0);
  return css.slice(start, css.indexOf('}', start));
}

/**
 * Value of a custom property in a theme block.
 *
 * @param block - Theme block text
 * @param name - Property name without dashes
 * @returns Hex colour
 */
function token(block: string, name: string): string {
  const match = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(block);
  return (match as RegExpExecArray)[1] as string;
}

/**
 * WCAG relative luminance of a hex colour.
 *
 * @param hex - `#rrggbb`
 * @returns Luminance
 */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const c = parseInt(hex.slice(at, at + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * WCAG contrast ratio of two colours.
 *
 * @param a - Colour
 * @param b - Colour
 * @returns Ratio
 */
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (hi + 0.05) / (lo + 0.05);
}

const STATION = {
  code: 'TTPP',
  name: 'Port of Spain',
  lat: 10,
  lng: -61,
  health: { mt: 100, tt: 0, xsd: 100, syntax: 100, avail: null, hasSchedule: false },
} as unknown as LmpStation;

describe('Live map review findings (helpers)', () => {
  it('L5 markers closer than 40 px are crowded, others are not', () => {
    expect(LMP_CROWD_PX).toBe(40);
    const crowded = crowdedCodes([
      { code: 'A', x: 0, y: 0 },
      { code: 'B', x: 30, y: 10 },
      { code: 'C', x: 200, y: 0 },
      { code: 'D', x: 210, y: 100 },
    ]);
    expect([...crowded].sort()).toEqual(['A', 'B']);
    expect(crowdedCodes([])).toEqual(new Set());
  });

  it('L5 a compact marker keeps the code and leaves out the value', () => {
    const html = markerHtml(STATION, 'tt', false, true);
    expect(html).toContain('TTPP');
    expect(html).not.toContain('lmp-mk__val');
    expect(markerHtml(STATION, 'tt', false)).toContain('lmp-mk__val');
  });

  it('L8 the selected station replaces ?station= without a new entry', () => {
    window.history.replaceState({ k: 1 }, '', '/live-map?station=TTPP#x');
    const length = window.history.length;
    replaceStationParam('TBPB');
    expect(window.location.search).toBe('?station=TBPB');
    expect(window.location.hash).toBe('#x');
    expect(window.history.length).toBe(length);
    expect(window.history.state).toEqual({ k: 1 });
  });

  it('View reports asks the feed for TAF on TAF timeliness, else METAR', () => {
    expect(feedSearch('TTPP', 'tt')).toBe('?station=TTPP&product=TAF');
    expect(feedSearch('TTPP', 'mt')).toBe('?station=TTPP&product=METAR');
    expect(feedSearch('T&P', 'age')).toBe('?station=T%26P&product=METAR');
  });

  it('M6 the map box spans the panel width, at most 460 px tall', () => {
    const box = rule(mapCss, '.lmp-box');
    expect(box).toContain('width: 100%;');
    expect(box).toContain('max-height: calc(460 * var(--px));');
  });

  it('L2 the Colour by label row is a 44 px target around the 36 px select', () => {
    expect(rule(mapCss, '.lmp-legend__by')).toContain(
      'min-height: calc(44 * var(--px));',
    );
    expect(rule(mapCss, '.lmp-legend__by .bp-in')).toContain(
      'min-height: calc(36 * var(--px));',
    );
  });

  it('M7 the region chip text passes 4.5:1 in light, dark, hc and hcd', () => {
    const chip = rule(mapCss, '.lmp-chip');
    expect(chip).toContain('background: var(--selected);');
    expect(chip).toContain('color: var(--on-solid);');
    const blocks = [
      ':root {',
      "[data-theme='dark'] {",
      "[data-theme='hc'] {",
      "[data-theme='hcd'] {",
    ];
    for (const head of blocks) {
      const start = themeCss.indexOf(head);
      const block = themeCss.slice(start, themeCss.indexOf('}', start));
      const ratio = contrast(token(block, 'selected'), token(block, 'on-solid'));
      expect(ratio, head).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('Lead-13 the Colour by label takes the 12.25 px legend row size', () => {
    expect(rule(mapCss, '.lmp-legend')).toContain('font-size: 0.875rem;');
    expect(rule(mapCss, '.lmp-legend__by')).toContain('font-size: inherit;');
  });

  it('Lead-21 the selected marker has no outline; only focus draws one', () => {
    expect(rule(mapCss, '.lmp-mk--on')).not.toContain('outline');
    expect(
      rule(mapCss, '.leaflet-marker-icon.lmp-mk-icon:focus-visible .lmp-mk'),
    ).toContain('outline: 3px solid');
  });
});
