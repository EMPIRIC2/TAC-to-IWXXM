/**
 * Words of the report form on Convert: field names, help and buttons, as the
 * design canvas writes them (Convert.dc.html).
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import type { OperatorVisibleCopyEntry } from '@/models/operatorCopy';

/** Fixed words of the form. */
export const FORM_COPY = {
  typeLabel: 'Report type',
  modeLabel: 'How to enter the report',
  modeText: 'Text',
  modeForm: 'Form',
  stripLabel: 'Report being built. Choose a group to edit it',
  allRead: 'All groups read. Enter moves to the next one.',
  empty: 'Type each group, or paste a report into any field.',
  someOther: 'Some of this report has no field. See the note below.',
  noField: 'No field for:',
  keptAsTyped: 'Kept as typed. Switch to Text to change it.',
  offline: 'Checks need a connection.',
  checksFailed: 'The checks did not run. They run again after the next change.',
  notAvailable: 'Not available',
  undo: 'Undo',
  skyRemoved: 'Weather and cloud removed',
  groupsRemoved: 'Groups removed',
  locationIndicator: 'Location indicator',
  issued: 'Issued',
  change: 'Change',
  changeHelp: 'what kind of change it is',
  baseForecast: 'Base forecast',
  wholeForecast: 'Whole TAF',
  nothingEntered: 'Nothing entered',
  noPeriod: 'No period yet',
  noChange: 'no change',
  notListed: 'Not in the official list. Kept as typed.',
  useAsTyped: 'Use as typed. Not in the official list.',
  moreWeather: 'Another weather group',
  moreCloud: 'Another cloud layer',
  moreRunway: 'Another runway',
} as const;

/** Words of a repeated group's add button, by field. */
export const MORE_LABELS: Record<string, string> = {
  wx: FORM_COPY.moreWeather,
  cloud: FORM_COPY.moreCloud,
  rvr: FORM_COPY.moreRunway,
};

/** Words of the three report marks. */
export const MARK_WORDS = {
  COR: 'Corrected report',
  AUTO: 'No human observer',
  NIL: 'Report missing',
} as const;

/** Units of a field, with their button words. */
export const UNIT_WORDS: Record<
  'wind' | 'vis' | 'qnh',
  readonly (readonly [string, string])[]
> = {
  wind: [
    ['KT', 'kt'],
    ['MPS', 'm/s'],
  ],
  vis: [
    ['M', 'metres'],
    ['SM', 'miles'],
  ],
  qnh: [
    ['Q', 'hPa'],
    ['A', 'inHg'],
  ],
};

/**
 * Name, sample, help and examples of a field.
 * @example
 * // FIELD_INFO.wind.label; // 'Wind'
 */
export interface FieldInfo {
  label: string;
  sample: string;
  help: string;
  examples: readonly string[];
}

const info = (
  label: string,
  sample: string,
  help: string,
  examples: readonly string[] = [],
): FieldInfo => ({ label, sample, help, examples });

/** Fields of METAR, SPECI and TAF. */
export const FIELD_INFO: Record<string, FieldInfo> = {
  station: info('Station', 'TTPP', 'four-letter location indicator', [
    'TTPP',
    'TBPB',
    'TLPL',
  ]),
  time: info('Day and time', '241200Z', 'day, hour, minute in UTC', ['241200Z']),
  wind: info('Wind', '10012KT', 'direction, speed, gust', [
    '10012KT',
    '10018G30KT',
    '00000KT',
  ]),
  vis: info('Visibility', '9999', 'how far you can see', ['9999', '4000', 'CAVOK']),
  rvr: info('Runway visual range', 'R10/1200', 'runway, then metres', [
    'R10/1200',
    'R28/P2000',
  ]),
  wx: info('Weather', 'optional', 'intensity, type, what is falling', [
    '-SHRA',
    '+TSRA',
    'BR',
  ]),
  cloud: info('Cloud', 'FEW018', 'amount and base in hundreds of feet', [
    'BKN015',
    'SCT020CB',
    'NSC',
  ]),
  temp: info('Air / dew point', '29/24', 'whole °C, M for minus', ['29/24', 'M02/M05']),
  qnh: info('Pressure (QNH)', 'Q1013', 'at sea level', ['Q1013']),
  recent: info('Recent weather', 'RERA', 'weather since the last report', [
    'RERA',
    'RETS',
  ]),
  shear: info('Wind shear', 'WS R10', 'runway affected', ['WS R10', 'WS ALL RWY']),
  trend: info('Trend', 'NOSIG', 'next two hours', ['NOSIG', 'TEMPO 4000 SHRA']),
  rmk: info('Remarks', 'RMK …', 'national notes, kept as typed'),
  valid: info('Valid', '2412/2512', 'from day and hour, to day and hour', [
    '2412/2512',
    '2412/2618',
  ]),
  period: info('Period', '2414/2418', 'from day and hour, to day and hour', [
    '2414/2418',
  ]),
};

/** Sample and examples of a field in its second unit, and of an `FM` period. */
export const UNIT_EXAMPLES: Record<string, readonly string[]> = {
  MPS: ['10006MPS', '10009G15MPS', '00000MPS'],
  SM: ['10SM', '3SM', '1 1/2SM'],
  A: ['A2992'],
  FM: ['241800'],
};

/** Kinds of change in a TAF. */
export const CHANGE_WORDS: Record<string, string> = {
  BECMG: 'Lasting change',
  TEMPO: 'Comes and goes',
  FM: 'New conditions from',
  PROB30: 'Chance of change',
  PROB40: 'Chance of change',
  'PROB30 TEMPO': 'Chance of change',
  'PROB40 TEMPO': 'Chance of change',
};

/**
 * Words after another report type took the place of a report.
 * @example
 * // reportRemoved('METAR'); // 'METAR report removed'
 */
export function reportRemoved(type: string): string {
  return `${type} report removed`;
}

/**
 * Words after a group was taken out: `Cloud 2 removed`.
 * @example
 * // removedText('Weather'); // 'Weather removed'
 */
export function removedText(label: string): string {
  return `${label} removed`;
}

/**
 * Name of a remove button: `Remove wind`.
 * @example
 * // removeLabel('Wind'); // 'Remove wind'
 */
export function removeLabel(label: string): string {
  return `Remove ${label.charAt(0).toLowerCase()}${label.slice(1)}`;
}

/**
 * Name of the button that removes a change group.
 * @example
 * // removeChangeLabel('TEMPO'); // 'Remove TEMPO'
 */
export function removeChangeLabel(kind: string): string {
  return `Remove ${kind}`;
}

/**
 * Name of the two unit buttons of a field.
 * @example
 * // unitLabel('Wind'); // 'Wind unit'
 */
export function unitLabel(label: string): string {
  return `${label} unit`;
}

/**
 * Words of the value before a change of unit.
 * @example
 * // wasText('10012KT'); // '(was 10012KT)'
 */
export function wasText(old: string): string {
  return `(was ${old})`;
}

/**
 * Words for a screen reader about the forecast timeline.
 * @param bars - Change groups on the timeline, as `TEMPO 2414/2418`
 * @example
 * // timelineLabel(['TEMPO 2414/2418']);
 */
export function timelineLabel(bars: string[]): string {
  return bars.length > 0
    ? `Forecast timeline: ${bars.join(', ')}`
    : 'Forecast timeline with no changes';
}

/** Copy catalog entries of the form. */
export const FORM_COPY_ENTRIES: OperatorVisibleCopyEntry[] = [
  ...Object.entries(FORM_COPY).map(([key, text]) => ({ id: `form.${key}`, text })),
  ...Object.entries(MARK_WORDS).map(([key, text]) => ({
    id: `form.mark.${key}`,
    text,
  })),
  ...Object.entries(FIELD_INFO).flatMap(([key, field]) => [
    { id: `form.field.${key}.label`, text: field.label },
    { id: `form.field.${key}.help`, text: field.help },
  ]),
  ...Object.entries(CHANGE_WORDS).map(([key, text]) => ({
    id: `form.change.${key}`,
    text,
  })),
  { id: 'form.removed', text: removedText('Weather') },
  { id: 'form.report-removed', text: reportRemoved('METAR') },
  { id: 'form.remove', text: removeLabel('Weather') },
  { id: 'form.remove-change', text: removeChangeLabel('TEMPO') },
  { id: 'form.unit', text: unitLabel('Wind') },
  { id: 'form.was', text: wasText('10012KT') },
  { id: 'form.timeline', text: timelineLabel(['TEMPO 2414/2418']) },
  { id: 'form.timeline-empty', text: timelineLabel([]) },
];
