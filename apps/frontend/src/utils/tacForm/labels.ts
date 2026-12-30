/**
 * Labels of the advisories and the volcano notice, by section of the form.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import type { LabelReportType } from './types';

/**
 * One section of the form.
 * @example
 * // const section: LabelSection = { title: 'Closing', labels: ['RMK'], optional: [] };
 */
export interface LabelSection {
  title: string;
  labels: readonly string[];
  /** Labels that the form shows when the report has them, or on request. */
  optional: readonly string[];
}

const section = (
  title: string,
  labels: readonly string[],
  optional: readonly string[] = [],
): LabelSection => ({ title, labels, optional });

/** Labels of the forecasts, a number of hours apart. */
const forecasts = (names: readonly string[], hours: readonly number[]) =>
  hours.flatMap((hour) => names.map((name) => `FCST ${name} +${hour} HR`));

/** Sections of each report type, in report order. */
export const LABEL_SECTIONS: Record<LabelReportType, readonly LabelSection[]> = {
  VAA: [
    section(
      'Report',
      [
        'DTG',
        'VAAC',
        'VOLCANO',
        'PSN',
        'AREA',
        'SOURCE ELEV',
        'ADVISORY NR',
        'INFO SOURCE',
        'ERUPTION DETAILS',
      ],
      ['STATUS'],
    ),
    section('Observed ash', ['OBS VA DTG', 'OBS VA CLD']),
    section('Forecast ash', forecasts(['VA CLD'], [6, 12, 18])),
    section('Closing', ['RMK', 'NXT ADVISORY']),
  ],
  TCA: [
    section('Report', ['DTG', 'TCAC', 'TC', 'ADVISORY NR'], ['STATUS']),
    section('Observed', ['OBS PSN', 'CB', 'MOV', 'INTST CHANGE', 'C', 'MAX WIND']),
    section('Forecast', forecasts(['PSN', 'MAX WIND'], [6, 12, 18, 24])),
    section('Closing', ['RMK', 'NXT MSG']),
  ],
  SWXA: [
    section(
      'Report',
      ['DTG', 'SWXC', 'SWX EFFECT', 'ADVISORY NR'],
      ['STATUS', 'NR RPLC'],
    ),
    section('Observed', ['OBS SWX']),
    section('Forecast', forecasts(['SWX'], [6, 12, 18, 24])),
    section('Closing', ['RMK', 'NXT ADVISORY']),
  ],
  VONA: [
    section('Report', ['DTG', 'NOTICE NR', 'SVO', 'AREA'], ['STATUS']),
    section('Volcano', ['VOLCANO', 'PSN', 'SOURCE ELEV', 'ACT STS']),
    section('Colour code and activity', [
      'CURRENT COLOUR CODE',
      'PREVIOUS COLOUR CODE',
      'ONSET',
      'DUR',
    ]),
    section('Ash cloud', ['VA CLD HGT', 'HGT SOURCE', 'MOV']),
    section('Closing', ['CTC', 'RMK', 'NXT NOTICE']),
  ],
};

/** Labels in report order; the notice has another order than its form. */
const ORDER: Record<LabelReportType, readonly string[]> = {
  VAA: ['STATUS', ...LABEL_SECTIONS.VAA.flatMap((one) => one.labels)],
  TCA: ['STATUS', ...LABEL_SECTIONS.TCA.flatMap((one) => one.labels)],
  SWXA: [
    'STATUS',
    ...(LABEL_SECTIONS.SWXA[0] as LabelSection).labels,
    'NR RPLC',
    ...LABEL_SECTIONS.SWXA.slice(1).flatMap((one) => one.labels),
  ],
  VONA: [
    'STATUS',
    'DTG',
    'VOLCANO',
    'PSN',
    'AREA',
    'SOURCE ELEV',
    'NOTICE NR',
    'CURRENT COLOUR CODE',
    'PREVIOUS COLOUR CODE',
    'SVO',
    'ACT STS',
    'ONSET',
    'DUR',
    'VA CLD HGT',
    'HGT SOURCE',
    'MOV',
    'CTC',
    'RMK',
    'NXT NOTICE',
  ],
};

/** First line of each report. */
export const LABEL_TITLES: Record<LabelReportType, string> = {
  VAA: 'VA ADVISORY',
  TCA: 'TC ADVISORY',
  SWXA: 'SWX ADVISORY',
  VONA: 'VONA',
};

/**
 * Labels of a report type, in report order.
 * @example
 * // labelsOf('TCA')[0]; // 'STATUS'
 */
export function labelsOf(type: LabelReportType): readonly string[] {
  return ORDER[type];
}

/**
 * Hours of a forecast label, or null.
 * @example
 * // hoursOf('FCST PSN +6 HR'); // 6
 */
export function hoursOf(label: string): number | null {
  const match = /\+(\d+) HR$/.exec(label);
  return match ? Number(match[1]) : null;
}
