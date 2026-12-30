/**
 * Questions of Guided for each report type.
 * [Corpus: tests TC-UFB-071] [Corpus: fr FR-111]
 */
import { describe, expect, it } from 'vitest';

import { CONVERT_EXAMPLES } from '../convertExamples';
import { startState, typeValue } from './actions';
import { openStep } from './hazardActions';
import { guidedSections } from './steps';
import type { FormReportType } from './types';

const sections = (type: FormReportType, tac = CONVERT_EXAMPLES[type] ?? '') =>
  guidedSections(startState(type, tac));
const names = (type: FormReportType, tac?: string) =>
  sections(type, tac).map((one) => [one.title, one.steps.map((step) => step.name)]);
const optional = (type: FormReportType, tac?: string) =>
  sections(type, tac).flatMap((one) =>
    one.steps.filter((step) => step.isOptional).map((step) => step.id),
  );

describe('AC20 questions of Guided', () => {
  it('asks a METAR field by field, with a number for each cloud layer', () => {
    expect(names('METAR')).toEqual([
      [
        '',
        [
          'Station',
          'Day and time',
          'Wind',
          'Visibility',
          'Weather',
          'Cloud 1',
          'Cloud 2',
          'Air / dew point',
          'Pressure (QNH)',
          'Trend',
        ],
      ],
    ]);
    expect(optional('METAR')).toEqual(['wx#0', 'cloud#1', 'trend']);
  });

  it('asks the heading, the base forecast and each change of a TAF', () => {
    expect(names('TAF')).toEqual([
      ['Report', ['Station', 'Day and time', 'Valid']],
      ['Base forecast', ['Wind', 'Visibility', 'Weather', 'Cloud 1', 'Cloud 2']],
      [
        'TEMPO 2414/2418',
        ['Change', 'Period', 'Wind', 'Visibility', 'Weather', 'Cloud'],
      ],
      [
        'BECMG 2422/2424',
        ['Change', 'Period', 'Wind', 'Visibility', 'Weather', 'Cloud'],
      ],
    ]);
    expect(optional('TAF').filter((id) => id.startsWith('0.'))).toEqual([
      '0.wind',
      '0.vis',
      '0.wx#0',
      '0.cloud#0',
    ]);
    expect(names('TAF', 'TAF TTPP TEMPO=')[2]?.[0]).toBe('TEMPO');
  });

  it('asks a SIGMET in four sections, with the area on its own', () => {
    expect(names('SIGMET')).toEqual([
      ['Heading', ['Air traffic unit', 'SIGMET number', 'Valid', 'Watch office']],
      ['Hazard', ['Region', 'Hazard', 'Status', 'At']],
      ['Area', ['Area']],
      ['Details', ['Level', 'Movement', 'Intensity']],
    ]);
    expect(optional('SIGMET')).toEqual(['at', 'lev', 'mov']);
  });

  it('does not need corners when the area is in words', () => {
    const tac =
      'TTZP SIGMET 2 VALID 241200/241600 TTPP-\nTTZP PIARCO FIR EMBD TS OBS N OF N1200 NC=';
    expect(optional('SIGMET', tac)).toContain('area');
  });

  it('asks the lines of an advisory, and a forecast step after it is added', () => {
    const titles = sections('TCA').map((one) => one.title);
    expect(titles).toEqual(['Report', 'Observed', 'Forecast', 'Closing']);
    expect(optional('TCA')).toEqual(['FCST PSN +6 HR', 'FCST MAX WIND +6 HR']);
    const start = startState('TCA', '');
    const forecast = (state: typeof start) =>
      guidedSections(state)
        .find((one) => one.title === 'Forecast')
        ?.steps.map((step) => step.name);
    expect(forecast(start)).toBeUndefined();
    expect(forecast(openStep(start, 'FCST PSN +6 HR'))).toEqual([
      'Position in 6 hours',
      'Maximum wind in 6 hours',
    ]);
  });

  it('asks only station and time of a missing report', () => {
    const missing = typeValue(
      startState('SPECI', 'SPECI TTPP NIL='),
      'time',
      '241200Z',
    );
    expect(guidedSections(missing)[0]?.steps.map((step) => step.id)).toEqual([
      'station',
      'time',
    ]);
  });
});
