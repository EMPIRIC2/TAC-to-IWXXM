/**
 * METAR/SPECI field metrics for decode charts (F9 value-aware segments).
 *
 * [Corpus: product §F9] [Corpus: domain] live decode segment contract
 */

import type { DecodeSegmentLike } from '@/utils/groupDecodeSegments';
import { windCueFromSegments } from '@/utils/decodeVisuals';

/**
 * Type `MetarFieldKind`.
 * @example
 * const _ = true;
 */
export type MetarFieldKind = 'wind' | 'visibility' | 'sky' | 'temperature' | 'pressure';

/**
 * Type `MetarFieldMetric`.
 * @example
 * const _ = true;
 */
export type MetarFieldMetric = {
  kind: MetarFieldKind;
  code: string;
  title: string;
  primary: string;
  secondary?: string;
  /** 0–100 chart fill when present */
  barPercent?: number;
  /** Compass bearing when wind is steady */
  windDegrees?: number | null;
};

const WIND_CODE = /^(?:VRB|(?:\d{3}))\d{2,3}(?:G\d{2,3})?KT$/;
const VIS_CODE = /^(?:\d+(?:\/\d+)?|\d+\/\d+)SM$|^P?\d+SM$|^CAVOK$/i;
const SKY_CODE = /^(?:FEW|SCT|BKN|OVC|CLR|SKC|VV|NSC|NCD)\d{3}$/i;
const TEMP_CODE = /^M?\d{2}\/M?\d{2}$/;
const PRESSURE_CODE = /^(?:A\d{4}|Q\d{4})$/;

const RE_TEMP_C = /(-?\d+)\s*°C/i;
const RE_DEW = /dew(?:point)?\s*(-?\d+)\s*°C/i;
const RE_VIS_SM = /(\d+(?:\.\d+)?)\s*statute\s*mile/i;
const RE_VIS_M = /(\d+)\s*m\b/i;
const RE_INHG = /(\d{2}\.\d{2})\s*inHg/i;
const RE_INHG_TOKEN = /(\S+)\s*inHg/i;
const RE_HPA = /(\d{3,4})\s*hPa/i;
const RE_FT = /([\d,]+)\s*ft/i;

const FIELD_TITLES: Record<MetarFieldKind, string> = {
  wind: 'Wind',
  visibility: 'Visibility',
  sky: 'Sky',
  temperature: 'Temperature',
  pressure: 'Altimeter',
};

/**
 * Whether decode charts apply to this product family.
 *
 * @param product - Decoded product id
 * @returns True for METAR family decode charts
 * @example
 * const _ = true;
 */
export function isMetarFamilyProduct(product?: string): boolean {
  const p = product?.trim().toUpperCase();
  return p === 'METAR' || p === 'SPECI';
}

/**
 * True when the segment describes surface wind.
 *
 * @param code - Normalized token
 * @param explanation - Plain-language row
 */
function isWindSegment(code: string, explanation: string): boolean {
  return (
    WIND_CODE.test(code) ||
    (/\bwind\b/i.test(explanation) &&
      (WIND_CODE.test(code) || /\bkt\b/i.test(explanation)))
  );
}

/**
 * True when the segment describes visibility.
 *
 * @param code - Normalized token
 * @param explanation - Plain-language row
 */
function isVisibilitySegment(code: string, explanation: string): boolean {
  return VIS_CODE.test(code) || /visibility/i.test(explanation);
}

/**
 * True when the segment describes sky or ceiling layers.
 *
 * @param code - Normalized token
 * @param explanation - Plain-language row
 */
function isSkySegment(code: string, explanation: string): boolean {
  return SKY_CODE.test(code) || /sky|cloud|ceiling|clear below/i.test(explanation);
}

/**
 * True when the segment describes temperature or dewpoint.
 *
 * @param code - Normalized token
 * @param explanation - Plain-language row
 */
function isTemperatureSegment(code: string, explanation: string): boolean {
  return TEMP_CODE.test(code) || /temperature/i.test(explanation);
}

/**
 * True when the segment describes altimeter or QNH.
 *
 * @param code - Normalized token
 * @param explanation - Plain-language row
 */
function isPressureSegment(code: string, explanation: string): boolean {
  return PRESSURE_CODE.test(code) || /altimeter|qnh|pressure/i.test(explanation);
}

const SEGMENT_CLASSIFIERS: Array<{
  kind: MetarFieldKind;
  matches: (code: string, explanation: string) => boolean;
}> = [
  { kind: 'wind', matches: isWindSegment },
  { kind: 'visibility', matches: isVisibilitySegment },
  { kind: 'sky', matches: isSkySegment },
  { kind: 'temperature', matches: isTemperatureSegment },
  { kind: 'pressure', matches: isPressureSegment },
];

/**
 * Map one decode segment to a METAR field kind when recognized.
 *
 * @param seg - Value-aware decode row
 * @returns Field kind or null when not a chart dimension
 */
function classifySegment(seg: DecodeSegmentLike): MetarFieldKind | null {
  const code = seg.code.replace(/\s+/g, '').toUpperCase();
  const exp = seg.explanation;
  const hit = SEGMENT_CLASSIFIERS.find((rule) => rule.matches(code, exp));
  return hit?.kind ?? null;
}

/**
 * Chart fill percent for visibility explanations.
 *
 * @param explanation - Plain-language visibility text
 * @param code - Raw token
 * @returns 0–100 or undefined
 */
function visibilityBarPercent(explanation: string, code: string): number | undefined {
  const sm = RE_VIS_SM.exec(explanation);
  if (sm) {
    const miles = Number(sm[1]);
    return Math.min(100, (miles / 10) * 100);
  }
  const m = RE_VIS_M.exec(explanation);
  if (m) {
    const metres = Number(m[1]);
    return Math.min(100, (metres / 10_000) * 100);
  }
  if (/^CAVOK$/i.test(code.trim())) {
    return 100;
  }
  return undefined;
}

/**
 * Chart fill percent for temperature on a fixed °C scale.
 *
 * @param celsius - Air temperature in °C
 * @returns 0–100
 */
function temperatureBarPercent(celsius: number): number {
  const clamped = Math.max(-40, Math.min(40, celsius));
  return ((clamped + 40) / 80) * 100;
}

/**
 * Chart fill percent for altimeter in inHg.
 *
 * @param inHg - Altimeter reading
 * @returns 0–100
 */
function pressureBarPercent(inHg: number): number {
  const clamped = Math.max(28, Math.min(31.5, inHg));
  return ((clamped - 28) / 3.5) * 100;
}

/**
 * Apply visibility-specific primary text and bar fill.
 *
 * @param base - Metric shell
 * @param seg - Source segment
 */
function enrichVisibilityMetric(base: MetarFieldMetric, seg: DecodeSegmentLike): void {
  base.barPercent = visibilityBarPercent(seg.explanation, seg.code);
  const sm = RE_VIS_SM.exec(seg.explanation);
  if (sm?.[1]) {
    base.primary = sm[1];
    base.secondary = 'statute miles';
  } else if (/CAVOK/i.test(seg.code)) {
    base.primary = 'CAVOK';
    base.secondary = 'ceiling and visibility OK';
  }
}

/**
 * Apply sky layer height when present in the explanation.
 *
 * @param base - Metric shell
 * @param seg - Source segment
 */
function enrichSkyMetric(base: MetarFieldMetric, seg: DecodeSegmentLike): void {
  if (/clear below|no ceiling|clear sky/i.test(seg.explanation)) {
    base.barPercent = 0;
    base.secondary = 'no ceiling layer';
    return;
  }
  const ft = RE_FT.exec(seg.explanation);
  const ftText = ft?.[1];
  if (!ftText) {
    return;
  }
  base.secondary = `${ftText} ft`;
  base.barPercent = Math.min(100, (Number(ftText.replace(/,/g, '')) / 30_000) * 100);
}

/**
 * Apply temperature and dewpoint values when both are parsed.
 *
 * @param base - Metric shell
 * @param seg - Source segment
 */
function enrichTemperatureMetric(base: MetarFieldMetric, seg: DecodeSegmentLike): void {
  const t = RE_TEMP_C.exec(seg.explanation);
  const d = RE_DEW.exec(seg.explanation);
  if (!t || !d) {
    return;
  }
  const tc = Number(t[1]);
  const dc = Number(d[1]);
  base.primary = `${tc}°C`;
  base.secondary = `dew ${dc}°C`;
  base.barPercent = temperatureBarPercent(tc);
}

/**
 * Apply altimeter primary text and bar fill from inHg or hPa.
 *
 * @param base - Metric shell
 * @param seg - Source segment
 */
function enrichPressureMetric(base: MetarFieldMetric, seg: DecodeSegmentLike): void {
  const inHg = RE_INHG.exec(seg.explanation);
  const hpa = RE_HPA.exec(seg.explanation);
  if (inHg?.[1]) {
    const reading = inHg[1];
    const val = Number(reading);
    base.primary = reading;
    base.secondary = hpa ? `${hpa[1]} hPa` : 'inHg';
    base.barPercent = pressureBarPercent(val);
    return;
  }
  if (hpa) {
    base.primary = `${hpa[1]} hPa`;
    return;
  }
  const loose = RE_INHG_TOKEN.exec(seg.explanation);
  if (loose?.[1]) {
    base.primary = loose[1];
    base.secondary = 'inHg';
  }
}

/**
 * Build one chart metric from a classified segment.
 *
 * @param seg - Value-aware decode row
 * @param kind - METAR field kind
 * @returns Populated metric for the chart card
 */
function metricFromSegment(
  seg: DecodeSegmentLike,
  kind: MetarFieldKind,
): MetarFieldMetric {
  const wind = kind === 'wind' ? windCueFromSegments([seg]) : null;
  const base: MetarFieldMetric = {
    kind,
    code: seg.code,
    title: FIELD_TITLES[kind],
    primary: seg.explanation,
    windDegrees: kind === 'wind' ? (wind?.degrees ?? null) : undefined,
  };

  if (kind === 'visibility') {
    enrichVisibilityMetric(base, seg);
  } else if (kind === 'sky') {
    enrichSkyMetric(base, seg);
  } else if (kind === 'temperature') {
    enrichTemperatureMetric(base, seg);
  } else if (kind === 'pressure') {
    enrichPressureMetric(base, seg);
  }

  return base;
}

const KIND_ORDER: MetarFieldKind[] = [
  'wind',
  'visibility',
  'sky',
  'temperature',
  'pressure',
];

/**
 * Extract chart-ready METAR dimensions from value-aware decode rows.
 *
 * @param segments - Atomic decode segments (one token per row for METAR)
 * @returns Ordered metrics (first match per kind)
 * @example
 * const _ = true;
 */
export function metarMetricsFromSegments(
  segments: DecodeSegmentLike[],
): MetarFieldMetric[] {
  const seen = new Set<MetarFieldKind>();
  const found: MetarFieldMetric[] = [];
  for (const seg of segments) {
    const kind = classifySegment(seg);
    if (!kind || seen.has(kind)) {
      continue;
    }
    seen.add(kind);
    found.push(metricFromSegment(seg, kind));
  }
  return KIND_ORDER.flatMap((kind) => found.filter((m) => m.kind === kind));
}
