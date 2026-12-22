/**
 * Pure Dissemination page logic: reports, heading, forms, steps, previews
 * and the copy catalog.
 * [Corpus: tests] [Corpus: dissemination-posture]
 */

import { describe, expect, it } from 'vitest';

import { BetaApiError } from './betaApi';
import type { HeadingValues } from './disseminationApi';
import {
  contactsSummary,
  describeError,
  shortDate,
  toggleProduct,
  validateContact,
} from './disseminationForms';
import {
  buildDraftPayload,
  edisBlocked,
  fieldTag,
  iwxxmT1t2,
  pickTopic,
  previewMode,
  topicLabel,
  wis2Link,
} from './disseminationHeading';
import { DISSEMINATION_PAGE_COPY } from './disseminationPageCopy';
import {
  bulletinLine,
  pickSummary,
  reportProduct,
  reportStation,
  reportsFromSessions,
} from './disseminationReports';
import { session } from '@/test/dissemFixtures';
import { isAccepted, logSummary, recipientFor, stepMeta } from './disseminationSteps';

const VALUES: HeadingValues = {
  t1t2: 'SA',
  a1a2: 'TD',
  ii: '31',
  cccc: 'TTPP',
  yygggg: '111800',
  bbb: null,
};

describe('dissemination reports', () => {
  it('finds products and stations', () => {
    expect(reportProduct('TAF X', 'metar')).toBe('TAF');
    expect(reportProduct('X', 'speci')).toBe('SPECI');
    expect(reportProduct('X', 'sigmet')).toBeNull();
    expect(reportStation('METAR COR TTPP 111800Z')).toBe('TTPP');
    expect(reportStation('')).toBeNull();
    expect(bulletinLine({ product: 'METAR', tac: ' TTPP 111800Z= ' })).toBe(
      'METAR TTPP 111800Z=',
    );
    expect(pickSummary([], 'tac')).toBe('No report chosen');
    const rows = reportsFromSessions([
      session('a', [
        { tac_input: 'METAR TTPP 1=', content: '<x/>' },
        { tac_input: 'METAR TTPP 2=' },
      ]),
    ]);
    expect(rows.map((row) => row.passed)).toEqual([true, false]);
  });
});

describe('dissemination heading', () => {
  it('tags fields and maps IWXXM data types', () => {
    expect(fieldTag('bbb', null, false)).toBe('optional');
    expect(fieldTag('a1a2', null, false)).toBe('missing');
    expect(fieldTag('a1a2', 'TD', true)).toBe('over');
    expect(iwxxmT1t2('FC')).toBe('LC');
    expect(iwxxmT1t2(null)).toBeNull();
  });

  it('builds the WIS2 link and the EDIS rule', () => {
    expect(
      wis2Link(
        VALUES,
        'origin/a/wis2/x/data/recommended/weather/aviation/taf',
        'iwxxm',
      ),
    ).toBe('https://[cmo-wis2-node]/data/…/aviation/taf/SATD31_TTPP_111800.xml');
    expect(edisBlocked('edis', 'both')).toBe(true);
    expect(edisBlocked('wis2', 'iwxxm')).toBe(false);
  });

  it('builds a draft body without an empty subject', () => {
    const body = buildDraftPayload({
      reports: [],
      format: 'tac',
      values: VALUES,
      overrides: [],
      channel: 'edis',
      contactId: 'c1',
      topic: 't',
      subject: '  ',
    });
    expect(body).toMatchObject({
      title: 'SATD31 TTPP 111800',
      subject: null,
      topic: null,
      contact_id: 'c1',
    });
  });

  it('reads the preview only in dev builds', () => {
    expect(previewMode('?preview=sent', true)).toBe('sent');
    expect(previewMode('?preview=other', true)).toBeNull();
    expect(previewMode('?preview=confirm', false)).toBeNull();
  });
});

describe('dissemination forms and steps', () => {
  it('describes errors', () => {
    expect(describeError(new Error('x')).message).toContain('Could not load');
    expect(describeError(new BetaApiError(503, 'x')).message).toContain(
      'Could not load',
    );
    expect(describeError(new BetaApiError(422, 'Bad.'))).toEqual({
      message: 'Bad.',
      signIn: false,
    });
  });

  it('checks contacts and products', () => {
    expect(
      validateContact({
        name: 'A',
        channel: 'amhs',
        address: 'CN=X',
        products: ['ALL'],
      }),
    ).toEqual({});
    expect(toggleProduct(['ALL'], 'TAF')).toEqual(['TAF']);
    expect(
      contactsSummary([
        {
          id: 'a',
          name: 'A',
          channel: 'amhs',
          address: 'x',
          products: [],
          last_sent_at: null,
        },
      ]),
    ).toBe('1 contact: 1 AMHS.');
    expect(shortDate(null)).toBe('');
  });

  it('describes steps, recipients and the log', () => {
    expect(stepMeta(3, 1)).toMatchObject({ open: false, done: false, edge: 'neutral' });
    expect(recipientFor('edis', undefined).to).toBe('RTH Washington');
    expect(logSummary([])).toBe('Nothing sent today.');
    expect(isAccepted('Rejected')).toBe(false);
  });

  it('has no internal ids in the copy', () => {
    expect(DISSEMINATION_PAGE_COPY.length).toBeGreaterThan(100);
    for (const entry of DISSEMINATION_PAGE_COPY) {
      expect(entry.text).not.toMatch(/\b(FR|TC|EV|ADR)-\d|\[Corpus/);
    }
    expect(
      DISSEMINATION_PAGE_COPY.some((entry) => entry.id === 'dissem.worksNow.0'),
    ).toBe(true);
    expect(DISSEMINATION_PAGE_COPY.map((entry) => entry.text).join(' ')).not.toMatch(
      /\bcore\b/,
    );
  });
});

describe('dissemination findings', () => {
  const METAR_T = 'origin/a/wis2/tt-cmo/data/recommended/weather/aviation/metar';
  const TAF_T = 'origin/a/wis2/tt-cmo/data/recommended/weather/aviation/taf';
  const TAF_R = [{ product: 'TAF' as const, tac: 'TAF X' }];

  it('M2: picks a full topic from WIS2 setup, or null without a centre-id', () => {
    expect(pickTopic(null, [], TAF_R)).toBeNull();
    expect(pickTopic(METAR_T, [], [])).toBeNull();
    expect(pickTopic(null, [METAR_T, TAF_T], TAF_R)).toBe(TAF_T);
    expect(pickTopic(null, [METAR_T, TAF_T], [])).toBe(METAR_T);
    expect(pickTopic(METAR_T, [METAR_T, TAF_T], TAF_R)).toBe(METAR_T);
    expect(pickTopic('…/data/recommended/weather/aviation/taf', [METAR_T], TAF_R)).toBe(
      METAR_T,
    );
    expect(topicLabel(TAF_T)).toBe('…/data/recommended/weather/aviation/taf');
    expect(topicLabel('plain')).toBe('plain');
    expect(wis2Link(VALUES, null, 'tac', TAF_R)).toContain('/aviation/taf/');
    expect(wis2Link(VALUES, null, 'tac')).toContain('/aviation/metar/');
  });

  it('M2: shows a 422 detail in plain words', () => {
    expect(
      describeError(
        new BetaApiError(
          422,
          'Value error, Use a WIS2 aviation topic for METAR or TAF from WIS2 setup.',
        ),
      ).message,
    ).toBe('Use a WIS2 aviation topic for METAR or TAF from WIS2 setup.');
    expect(
      describeError(new BetaApiError(409, 'You can keep up to 50 contacts.')).message,
    ).toBe('You can keep up to 50 contacts.');
  });

  it('M3: a passed step that is not complete is To do, not Done', () => {
    expect(stepMeta(1, 2, false)).toEqual({
      open: false,
      done: false,
      todo: true,
      edge: 'warn',
      tone: 'todo',
    });
    expect(stepMeta(1, 2)).toMatchObject({ done: true, todo: false });
    expect(stepMeta(2, 2, false)).toMatchObject({ open: true, todo: false });
  });
});
