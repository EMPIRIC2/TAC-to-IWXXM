/**
 * Lookup tables and regexes for the live map METAR decoder.
 * [Corpus: product §F37]
 *
 * Split from liveMapMetarDecode.ts to stay inside the line budget.
 */

/** COMPASS lookup table for the METAR decoder. */
export const COMPASS = [
  'N',
  'NNE',
  'NE',
  'ENE',
  'E',
  'ESE',
  'SE',
  'SSE',
  'S',
  'SSW',
  'SW',
  'WSW',
  'W',
  'WNW',
  'NW',
  'NNW',
] as const;

/** BODY_END lookup table for the METAR decoder. */
export const BODY_END = new Set(['RMK', 'TREND', 'NOSIG', 'BECMG', 'TEMPO']);
/** CLOUD_RE lookup table for the METAR decoder. */
export const CLOUD_RE = /^(FEW|SCT|BKN|OVC)(\d{3})(CB|TCU)?$/;
/** VV_RE lookup table for the METAR decoder. */
export const VV_RE = /^VV(\d{3})$/;
/** VIS_M_RE lookup table for the METAR decoder. */
export const VIS_M_RE = /^(\d{4})(?:NDV|[NESW]{1,2})?$/;
/** VIS_SM_RE lookup table for the METAR decoder. */
export const VIS_SM_RE = /^(P|M)?(\d+)?(?: ?(\d)\/(\d))?SM$/;
/** TEMP_RE lookup table for the METAR decoder. */
export const TEMP_RE = /^(M?\d{2})\/(M?\d{2}|\/\/)$/;
/** QNH_RE lookup table for the METAR decoder. */
export const QNH_RE = /^(Q|A)(\d{4})$/;
/** WX_RE lookup table for the METAR decoder. */
export const WX_RE =
  /^(\+|-|VC|RE)?(MI|BC|PR|DR|BL|SH|TS|FZ)?((?:DZ|RA|SN|SG|PL|GR|GS|UP|IC|BR|FG|FU|VA|DU|SA|HZ|PO|SQ|FC|SS|DS)*)$/;

/** WX_INTENSITY lookup table for the METAR decoder. */
export const WX_INTENSITY: Record<string, string> = {
  '+': 'heavy',
  '-': 'light',
  VC: 'nearby',
  RE: 'recent',
};
/** WX_DESCRIPTOR lookup table for the METAR decoder. */
export const WX_DESCRIPTOR: Record<string, string> = {
  MI: 'shallow',
  BC: 'patches of',
  PR: 'partial',
  DR: 'drifting',
  BL: 'blowing',
  SH: 'showers of',
  TS: 'thunderstorm',
  FZ: 'freezing',
};
/** WX_PHENOMENON lookup table for the METAR decoder. */
export const WX_PHENOMENON: Record<string, string> = {
  DZ: 'drizzle',
  RA: 'rain',
  SN: 'snow',
  SG: 'snow grains',
  PL: 'ice pellets',
  GR: 'hail',
  GS: 'small hail',
  UP: 'unknown precipitation',
  IC: 'ice crystals',
  BR: 'mist',
  FG: 'fog',
  FU: 'smoke',
  VA: 'volcanic ash',
  DU: 'dust',
  SA: 'sand',
  HZ: 'haze',
  PO: 'dust whirls',
  SQ: 'squalls',
  FC: 'funnel cloud',
  SS: 'sandstorm',
  DS: 'duststorm',
};
/** CLOUD_AMOUNT lookup table for the METAR decoder. */
export const CLOUD_AMOUNT: Record<string, string> = {
  FEW: 'few',
  SCT: 'scattered',
  BKN: 'broken',
  OVC: 'overcast',
};
/** PRECIP_CODES lookup table for the METAR decoder. */
export const PRECIP_CODES = new Set([
  'DZ',
  'RA',
  'SN',
  'SG',
  'PL',
  'GR',
  'GS',
  'UP',
  'IC',
]);
