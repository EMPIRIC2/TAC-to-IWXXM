/**
 * WIS2 setup step states, verdict and messages.
 * [Corpus: tests] [Corpus: fr FR-097] [Corpus: dissemination-posture]
 */

import { describe, expect, it } from 'vitest';

import { emptyWis2Setup, makeWis2Setup } from '@/test/wis2SetupFixtures';
import { BetaApiError } from './betaApi';
import { BETA_LOAD_FAILED } from './betaPagesCopy';
import { WIS2_TEXT } from './wis2SetupCopy';
import {
  defaultOpenStep,
  formatLabel,
  joinAnd,
  loadErrorText,
  productLabel,
  publishLine,
  saveErrorText,
  savedTime,
  stationsLine,
  stepViews,
  wis2Verdict,
} from './wis2SetupSteps';

describe('wis2SetupSteps', () => {
  it('labels products and formats', () => {
    expect(productLabel('metar_speci')).toBe('METAR and SPECI');
    expect(productLabel('speci')).toBe('SPECI');
    expect(productLabel('airmet')).toBe('AIRMET');
    expect(formatLabel('tac')).toBe('TAC');
  });

  it('joins words', () => {
    expect(joinAnd([])).toBe('');
    expect(joinAnd(['A'])).toBe('A');
    expect(joinAnd(['A', 'B', 'C'])).toBe('A, B and C');
  });

  it('describes stations', () => {
    expect(stationsLine('all')).toBe('all my stations');
    expect(stationsLine(['TTPP'])).toBe('1 station');
    expect(stationsLine(['TTPP', 'TAPA'])).toBe('2 stations');
  });

  it('builds the step 3 line', () => {
    expect(publishLine(makeWis2Setup())).toBe(
      'METAR, SPECI and TAF · IWXXM and TAC · 1 station',
    );
    const odd = makeWis2Setup({
      publish: { products: ['sigmet', 'x' as 'taf'], format: 'iwxxm', stations: 'all' },
    });
    expect(publishLine(odd)).toBe('SIGMET · IWXXM · all my stations');
  });

  it('works out step views for a done setup', () => {
    const setup = makeWis2Setup({
      catalogue: {
        title: 'Aviation reports',
        data_policy: 'recommended',
        description: '',
      },
      steps: {
        centre: 'done',
        connection: 'not_connected',
        publish: 'done',
        catalogue: 'done',
      },
    });
    const views = stepViews(setup);
    expect(views.s1).toEqual({
      state: 'done',
      line: 'Trinidad and Tobago · centre-id tt-met',
    });
    expect(views.s2.state).toBe('todo');
    expect(views.s3.state).toBe('done');
    expect(views.s4).toEqual({ state: 'done', line: 'Aviation reports' });
  });

  it('works out step views for an empty setup', () => {
    const views = stepViews(emptyWis2Setup());
    expect(views.s1).toEqual({ state: 'todo', line: WIS2_TEXT.step1Todo });
    expect(views.s3).toEqual({ state: 'todo', line: WIS2_TEXT.step3Todo });
    expect(views.s4).toEqual({ state: 'optional', line: WIS2_TEXT.step4Line });
  });

  it('opens the first To do step and builds the verdict', () => {
    expect(defaultOpenStep(makeWis2Setup())).toBe('s2');
    expect(defaultOpenStep(emptyWis2Setup())).toBe('s1');
    expect(wis2Verdict(makeWis2Setup())).toEqual({
      head: 'Not connected yet. 2 of 3 steps done',
      sub: WIS2_TEXT.verdictNext2,
      action: 'Go to step 2',
      next: 's2',
    });
    expect(wis2Verdict(emptyWis2Setup())).toEqual({
      head: 'Not connected yet. 0 of 3 steps done',
      sub: WIS2_TEXT.verdictNext1,
      action: 'Go to step 1',
      next: 's1',
    });
  });

  it('formats the save time', () => {
    expect(savedTime('2026-12-18T18:02:59Z')).toBe('18:02');
    expect(savedTime(null)).toBeUndefined();
    expect(savedTime('not a date')).toBeUndefined();
  });

  it('words save and load errors', () => {
    expect(saveErrorText(new Error('x'))).toBe(WIS2_TEXT.errorSave);
    expect(saveErrorText(new BetaApiError(401, 'x'))).toBe(WIS2_TEXT.error401);
    expect(saveErrorText(new BetaApiError(413, 'x'))).toBe(WIS2_TEXT.error413);
    expect(saveErrorText(new BetaApiError(422, 'Extra field.'))).toBe(
      'The service did not accept these details: Extra field.',
    );
    expect(saveErrorText(new BetaApiError(500, 'x'))).toBe(WIS2_TEXT.errorSave);
    expect(loadErrorText(new BetaApiError(401, 'x'))).toBe(WIS2_TEXT.error401);
    expect(loadErrorText(new BetaApiError(500, 'x'))).toBe(BETA_LOAD_FAILED);
    expect(loadErrorText('x')).toBe(BETA_LOAD_FAILED);
  });
});
