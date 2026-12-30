/**
 * Names of reports on tabs and rows.
 * [Corpus: tests TC-UFB-078] [Corpus: fr FR-111]
 */
import { describe, expect, it } from 'vitest';

import { CONVERT_EXAMPLES } from './convertExamples';
import { reportName } from './reportName';
import type { TacProduct } from './tacProduct';

const nameOf = (type: TacProduct) => reportName(type, CONVERT_EXAMPLES[type] as string);

describe('reportName', () => {
  it('names the station, unit, volcano or cyclone with the time', () => {
    expect(nameOf('METAR')).toEqual({ place: 'TTPP', time: '12:00' });
    expect(nameOf('TAF')).toEqual({ place: 'TTPP', time: '11:30' });
    expect(nameOf('SIGMET')).toEqual({ place: 'TTZP', time: '12:00' });
    expect(nameOf('VAA')).toEqual({ place: 'KARYMSKY', time: '01:30' });
    expect(nameOf('TCA')).toEqual({ place: 'GLORIA', time: '19:00' });
  });

  it('is empty for a report without them', () => {
    expect(reportName('METAR', 'METAR=')).toEqual({ place: '', time: '' });
  });
});
