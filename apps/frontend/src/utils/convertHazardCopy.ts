/**
 * Words of the SIGMET, AIRMET and advisory forms and of their map, as the
 * design canvas writes them (Convert.dc.html, MapPad.dc.html).
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109] [Corpus: fr FR-110]
 */
import type { OperatorVisibleCopyEntry } from '@/models/operatorCopy';
import { FIELD_INFO, type FieldInfo } from './convertFormCopy';

/** Fixed words. */
export const HAZARD_COPY = {
  reportSection: 'Report',
  hazardSection: 'What is happening',
  area: 'Area',
  volcano: 'Volcano',
  observed: 'Observed',
  corners: 'Corners',
  noCorners: 'No corners yet',
  needsThree: ', needs at least 3',
  edgesCross: ', edges cross',
  detailsRemoved: 'Hazard details removed',
  region: 'Flight information region',
  observedTime: 'Time',
  strength: 'Strength',
  areas: 'Areas affected',
  areasHelp: 'choose each that applies',
  otherArea: 'Longitudes, level or other area',
  otherAreaHelp: 'like W18000 - E18000 ABV FL340',
  map: 'Map',
  hideMap: 'Hide map',
  showMap: 'Show map',
  whatToDraw: 'What to draw',
  dragOnto: 'Drag onto the map:',
  fourSides: 'Four sides',
  triangle: 'Triangle',
  band: 'Band',
  undo: 'Undo',
  clear: 'Clear',
  undoDrawing: 'Undo drawing',
  clearDrawing: 'Clear drawing',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  fit: 'Fit the drawing',
  addCorner: 'Add corner',
  removeCorner: 'Remove corner',
  moveArea: 'Area. Arrow keys move it',
  dragShape: 'Drag a shape onto the map.',
  dragPosition: 'Drag the position onto the map.',
  dragDot: 'Drag the dot to move it.',
  dragDotOrRing: 'Drag the dot to move it, or the ring to change its size.',
  crossing: 'The edges cross. Drag a corner to fix it.',
  manyCorners: 'More than 7: remove some if you can.',
  dragCorner: 'Drag a corner, the area, or a small dot to add one.',
  still: 'Not moving',
  pullArrow: 'Drag for movement',
} as const;

const info = (
  label: string,
  sample = '',
  help = '',
  examples: readonly string[] = [],
): FieldInfo => ({ label, sample, help, examples });

/** Fields of SIGMET and AIRMET. */
const HAZARD_INFO: Record<string, FieldInfo> = {
  unit: info('Air traffic unit', 'TTZP', 'location indicator of the unit', ['TTZP']),
  seq: info('Report number', '2', 'restarts each day', ['1', 'T01']),
  sval: info(
    'Valid',
    '241200/241600',
    'start and end, up to 4 hours for most hazards',
    ['241200/241600'],
  ),
  mwo: info('Watch office', 'TTPP', 'office that issued it', ['TTPP']),
  fir: info('Region', 'TTZP PIARCO FIR', 'code and name of the FIR', [
    'TTZP PIARCO FIR',
  ]),
  phen: info('Hazard', '', 'what is happening'),
  volcano: info('Volcano', 'MT SOUFRIERE', 'name of the volcano'),
  vpsn: info('Volcano position', 'N1320 W06111', 'latitude then longitude'),
  cname: info('Cyclone name', 'GLORIA', 'name of the tropical cyclone'),
  cpsn: info('Centre position', 'N1200 W06000', 'latitude then longitude'),
  extent: info('Extent', 'WI 250NM OF TC CENTRE', 'size of the cloud'),
  hwind: info('Wind', '040/40KT', 'direction and mean speed', ['040/40KT']),
  hvis: info('Visibility', '1500M', 'in metres', ['1500M']),
  cause: info('Cause', 'BR', 'what reduces the visibility'),
  base: info('Base and top', '270/900M', 'in metres or feet', [
    '270/900M',
    '900/3000FT',
  ]),
  stat: info('Status', '', 'observed or forecast'),
  at: info('At', '1150Z', 'time seen or expected', ['1150Z']),
  lev: info('Level', 'TOP FL450', 'tops, or a layer', [
    'TOP FL450',
    'FL250/370',
    'SFC/FL100',
  ]),
  mov: info('Movement', 'W 10KT', 'towards, and speed', ['W 10KT', 'STNR']),
  chg: info('Intensity', '', 'how it is changing'),
  area: info('Area', '', 'latitude then longitude; the last corner closes by itself'),
};

/** Plain names of the labels, with their help. */
const LABEL_INFO: Record<string, FieldInfo> = {
  STATUS: info('Test or exercise', '', 'only in a report that is not real'),
  DTG: info(
    'Date and time of issue',
    '20240923/0130Z',
    'year, month, day, time in UTC',
  ),
  VAAC: info('Advisory centre'),
  TCAC: info('Advisory centre'),
  SWXC: info('Space weather centre'),
  VOLCANO: info('Volcano name and number'),
  PSN: info('Volcano position', 'N5403 E15927', 'latitude then longitude'),
  AREA: info('State or region'),
  'SOURCE ELEV': info('Summit elevation', '1536M AMSL', 'above mean sea level'),
  'ADVISORY NR': info('Advisory number', '2024/4', 'year, then number'),
  'NR RPLC': info('Replaced advisories', '2024/3', 'year, then number'),
  'INFO SOURCE': info('Information source'),
  'ERUPTION DETAILS': info('Eruption details'),
  'OBS VA DTG': info('When the ash was observed', '23/0100Z', 'day, then time in UTC'),
  'OBS VA CLD': info('Observed ash cloud', '', 'levels, corners, then movement'),
  RMK: info('Remarks', 'NIL', 'kept as typed'),
  'NXT ADVISORY': info('Next advisory', '20240923/0730Z'),
  TC: info('Cyclone name'),
  'OBS PSN': info('Observed position', '25/1800Z N2706 W07306', 'time, then position'),
  CB: info('Cumulonimbus cloud', 'WI 250NM OF TC CENTRE TOP FL500'),
  MOV: info('Movement', 'NW 20KMH', 'towards, and speed'),
  'INTST CHANGE': info('Intensity change'),
  C: info('Central pressure', '965HPA'),
  'MAX WIND': info('Maximum wind', '22MPS'),
  'NXT MSG': info('Next message', '20040925/2000Z'),
  'SWX EFFECT': info('Effect', '', 'what the space weather disturbs'),
  'OBS SWX': info('Observed space weather'),
  'NOTICE NR': info('Notice number', '2021/4', 'year, then number'),
  SVO: info('Volcano observatory'),
  'ACT STS': info('Activity'),
  'CURRENT COLOUR CODE': info('Aviation colour code now'),
  'PREVIOUS COLOUR CODE': info('Aviation colour code before'),
  ONSET: info('Start of the activity', 'NIL'),
  DUR: info('Length of the activity', 'NIL'),
  'VA CLD HGT': info('Height of the ash cloud', '15KM AMSL'),
  'HGT SOURCE': info('Source of the height'),
  CTC: info('Contacts'),
  'NXT NOTICE': info('Next notice'),
};

const STEP_NAMES: Record<string, string> = {
  'VA CLD': 'Ash cloud',
  PSN: 'Position',
  'MAX WIND': 'Maximum wind',
  SWX: 'Space weather',
};

/**
 * Name, sample, help and examples of a field of any report type.
 * @param name - Field, or label of an advisory
 * @example
 * // fieldInfo('FCST PSN +6 HR').label; // 'Position in 6 hours'
 */
export function fieldInfo(name: string): FieldInfo {
  const step = /^FCST (.+) \+(\d+) HR$/.exec(name);
  if (step) {
    return info(`${STEP_NAMES[step[1] as string]} in ${step[2]} hours`);
  }
  return (FIELD_INFO[name] ?? HAZARD_INFO[name] ?? LABEL_INFO[name]) as FieldInfo;
}

/** Words of the status and of a change of intensity. */
export const STATUS_WORDS: Record<string, string> = {
  OBS: 'Observed',
  FCST: 'Forecast',
};
export const INTENSITY_WORDS: Record<string, string> = {
  INTSF: 'Getting stronger',
  WKN: 'Weakening',
  NC: 'No change',
};

/**
 * Label of the number of a SIGMET or AIRMET.
 * @example
 * // numberLabel('AIRMET'); // 'AIRMET number'
 */
export function numberLabel(type: string): string {
  return `${type} number`;
}

/**
 * Words for a number of corners.
 * @example
 * // cornerCount(4); // '4 corners'
 */
export function cornerCount(count: number): string {
  return count === 1 ? '1 corner' : `${count} corners`;
}

/**
 * Words for a line that is not a position.
 * @example
 * // badCorner(2); // 'Line 2 is not a position, like N1200 W06000'
 */
export function badCorner(line: number): string {
  return `Line ${line} is not a position, like N1200 W06000`;
}

/**
 * Short name of a forecast step on the map.
 * @example
 * // stepLabel(6); // '+6 h'
 */
export function stepLabel(hours: number): string {
  return `+${hours} h`;
}

/**
 * Name of the button that shows a forecast step.
 * @example
 * // addStepLabel(12); // '+ Forecast +12 HR'
 */
export function addStepLabel(hours: number): string {
  return `+ Forecast +${hours} HR`;
}

/**
 * Name of the button that takes a forecast step out.
 * @example
 * // removeStepLabel(12); // 'Remove +12 HR'
 */
export function removeStepLabel(hours: number): string {
  return `Remove +${hours} HR`;
}

/**
 * Words after a forecast step was taken out.
 * @example
 * // stepRemoved(12); // 'Forecast +12 HR removed'
 */
export function stepRemoved(hours: number): string {
  return `Forecast +${hours} HR removed`;
}

/**
 * Name of the map for a screen reader.
 * @example
 * // mapLabel('Area'); // 'Map. Area. Arrow keys move the view'
 */
export function mapLabel(layer: string): string {
  return `Map. ${layer}. Arrow keys move the view`;
}

/**
 * Name of a button that adds a shape to the map.
 * @example
 * // addShapeLabel('Triangle'); // 'Add triangle to the map'
 */
export function addShapeLabel(shape: string): string {
  return `Add ${shape.charAt(0).toLowerCase()}${shape.slice(1)} to the map`;
}

/**
 * Name of a corner on the map.
 * @example
 * // cornerLabel(1, 'N1200 W06000');
 */
export function cornerLabel(place: number, position: string): string {
  return `Corner ${place}, ${position}. Arrow keys move it, Delete removes it`;
}

/**
 * Name of a position on the map.
 * @example
 * // positionLabel('Volcano', 'N5403 E15927');
 */
export function positionLabel(layer: string, position: string): string {
  return `${layer}, ${position}. Arrow keys move it`;
}

/**
 * Name of the movement arrow.
 * @example
 * // motionLabel('W 10'); // 'Movement, W 10. Left and right …'
 */
export function motionLabel(motion: string): string {
  return `Movement, ${motion}. Left and right arrow keys turn it, up and down change speed`;
}

/**
 * Name of the handle on the cloud radius.
 * @example
 * // ringLabel(250);
 */
export function ringLabel(miles: number): string {
  return `Cloud radius, ${miles} nautical miles. Up and down arrow keys change it`;
}

/** Copy catalog entries of these forms and the map. */
export const HAZARD_COPY_ENTRIES: OperatorVisibleCopyEntry[] = [
  ...Object.entries(HAZARD_COPY).map(([key, text]) => ({
    id: `hazard-form.${key}`,
    text,
  })),
  ...Object.entries({ ...HAZARD_INFO, ...LABEL_INFO }).flatMap(([key, field]) =>
    [
      { id: `hazard-form.field.${key}.label`, text: field.label },
      { id: `hazard-form.field.${key}.help`, text: field.help },
    ].filter((entry) => entry.text !== ''),
  ),
  ...Object.entries({ ...STATUS_WORDS, ...INTENSITY_WORDS }).map(([key, text]) => ({
    id: `hazard-form.word.${key}`,
    text,
  })),
  { id: 'hazard-form.step', text: fieldInfo('FCST PSN +6 HR').label },
  { id: 'hazard-form.number', text: numberLabel('SIGMET') },
  { id: 'hazard-form.corners', text: cornerCount(4) },
  { id: 'hazard-form.bad-corner', text: badCorner(2) },
  { id: 'hazard-form.add-step', text: addStepLabel(12) },
  { id: 'hazard-form.remove-step', text: removeStepLabel(12) },
  { id: 'hazard-form.step-removed', text: stepRemoved(12) },
  { id: 'hazard-form.map', text: mapLabel('Area') },
  { id: 'hazard-form.add-shape', text: addShapeLabel('Triangle') },
  { id: 'hazard-form.corner', text: cornerLabel(1, 'N1200 W06000') },
  { id: 'hazard-form.position', text: positionLabel('Volcano', 'N5403 E15927') },
  { id: 'hazard-form.motion', text: motionLabel('W 10') },
  { id: 'hazard-form.ring', text: ringLabel(250) },
];
