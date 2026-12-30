/**
 * Damaged work-store snapshots drop the bad reports (adversarial ADV-FE-02).
 * [Corpus: fr FR-085 FR-087] [Corpus: tests TC-UIR-214]
 */
import { beforeEach, describe, expect, it } from 'vitest';

import { DEFAULT_CONVERT_OPTIONS } from '@/models/workReport';
import { sampleReport } from '@/test/workSamples';
import { WORK_STORE_KEY, readStored, resetWorkStore } from './workStore';
import { cleanOptions, cleanPlace, isWorkReport } from './workStoreShape';

const store = (value: unknown) =>
  sessionStorage.setItem(WORK_STORE_KEY, JSON.stringify(value));

beforeEach(() => {
  resetWorkStore();
});

describe('isWorkReport', () => {
  it('accepts a full report, with or without a stop point', () => {
    expect(isWorkReport(sampleReport('a'))).toBe(true);
    expect(
      isWorkReport(
        sampleReport('b', {
          outcome: 'failed',
          xml: null,
          stop: {
            code: null,
            message: 'm',
            groupIndex: 1,
            groupCount: 2,
            groupRole: 'r',
            token: 't',
            start: 0,
            end: 1,
            fixHint: 'f',
            uncheckedGroups: 0,
          },
        }),
      ),
    ).toBe(true);
  });

  it.each([
    ['null', null],
    ['an array', []],
    ['no notes', { ...sampleReport('a'), notes: undefined }],
    ['a bad note', { ...sampleReport('a'), notes: [{ code: 'X', message: 1 }] }],
    ['a bad group', { ...sampleReport('a'), groups: [{ start: 'x' }] }],
    [
      'a note with an unknown level',
      { ...sampleReport('a'), notes: [{ code: 'X', message: 'm', level: 'loud' }] },
    ],
    ['a group with no end', { ...sampleReport('a'), groups: [{ start: 0 }] }],
    ['a group with no text', { ...sampleReport('a'), groups: [{ start: 0, end: 1 }] }],
    [
      'a group with no words',
      { ...sampleReport('a'), groups: [{ start: 0, end: 1, tac: 'A' }] },
    ],
    ['a bad outcome', { ...sampleReport('a'), outcome: 'maybe' }],
    ['a null output name', { ...sampleReport('a'), outputName: null }],
    ['a numeric xml', { ...sampleReport('a'), xml: 4 }],
    ['a bad stop', { ...sampleReport('a'), stop: { message: 'm' } }],
    ['no validation', { ...sampleReport('a'), validation: null }],
    [
      'bad validation messages',
      {
        ...sampleReport('a'),
        validation: { ...sampleReport('a').validation, messages: [1] },
      },
    ],
  ])('refuses %s', (_label, value) => {
    expect(isWorkReport(value)).toBe(false);
  });
});

describe('cleanOptions', () => {
  it('falls back field by field', () => {
    expect(cleanOptions(null)).toEqual(DEFAULT_CONVERT_OPTIONS);
    expect(
      cleanOptions({
        product: 12,
        outputName: null,
        keepRemarks: false,
      }),
    ).toEqual(DEFAULT_CONVERT_OPTIONS);
    expect(cleanOptions({ product: 'TAF', outputName: 'x', multiple: true })).toEqual({
      product: 'TAF',
      outputName: 'x',
    });
  });
});

describe('cleanPlace', () => {
  it('falls back field by field', () => {
    const start = { entryMode: 'text', reportIndex: 0, runIds: [] };
    expect(cleanPlace({})).toEqual(start);
    expect(cleanPlace({ entryMode: 'x', reportIndex: -1, runIds: [3] })).toEqual(start);
    const place = { entryMode: 'form', reportIndex: 1, runIds: ['a', null] };
    expect(cleanPlace(place)).toEqual(place);
  });
});

describe('readStored with the adversarial snapshots', () => {
  it.each([
    [{ reports: [null] }],
    [{ reports: [{ id: 'x' }], activeId: 'x' }],
    [{ reports: [{ id: 'x', outcome: 'failed', tac: 'METAR' }], activeId: 'x' }],
    [null],
  ])('drops bad reports and their active id: %j', (value) => {
    store(value);
    expect(readStored()).toMatchObject({ reports: [], activeId: null });
  });

  it('keeps good reports beside bad ones and cleans the options', () => {
    store({
      reports: [null, sampleReport('a')],
      activeId: 'a',
      options: { product: 12, multiple: 'yes', outputName: null },
    });
    const state = readStored();
    expect(state.reports.map((r) => r.id)).toEqual(['a']);
    expect(state.activeId).toBe('a');
    expect(state.options).toEqual(DEFAULT_CONVERT_OPTIONS);
  });
});
