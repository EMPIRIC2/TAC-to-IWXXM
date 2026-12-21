/**
 * WIS2 setup form logic: draft, checks and PATCH body.
 * [Corpus: tests] [Corpus: fr FR-097]
 */

import { describe, expect, it } from 'vitest';

import { emptyWis2Setup, makeWis2Setup } from '@/test/wis2SetupFixtures';
import { WIS2_TEXT } from './wis2SetupCopy';
import {
  draftFromSetup,
  draftToEdit,
  firstErrorField,
  isDraftChanged,
  parseStationList,
  stationListError,
  textFieldError,
  toggleProduct,
  validateDraft,
} from './wis2SetupForm';

describe('wis2SetupForm', () => {
  it('builds a draft from a setup with chosen stations', () => {
    const draft = draftFromSetup(makeWis2Setup());
    expect(draft.stationsMode).toBe('choose');
    expect(draft.stationList).toBe('TTPP');
    expect(draft.products).toEqual(['metar_speci', 'taf']);
  });

  it('builds a draft from a setup with all stations', () => {
    const draft = draftFromSetup(emptyWis2Setup());
    expect(draft.stationsMode).toBe('all');
    expect(draft.stationList).toBe('');
  });

  it('parses station lists without repeats', () => {
    expect(parseStationList(' ttpp, tapa;TTPP  ')).toEqual(['TTPP', 'TAPA']);
    expect(parseStationList('')).toEqual([]);
  });

  it('checks station lists', () => {
    expect(stationListError(' ')).toBe(WIS2_TEXT.stationsEmpty);
    expect(stationListError('TTPP 12AB TT')).toBe('Not an ICAO code: 12AB, TT.');
    const many = Array.from({ length: 51 }, (_, i) => `K${String(i).padStart(3, '0')}`);
    expect(stationListError(many.join(' '))).toBe(WIS2_TEXT.stationsTooMany);
    expect(stationListError('TTPP')).toBeUndefined();
  });

  it('checks text fields', () => {
    expect(textFieldError('centreId', 'Bad Id')).toBe(WIS2_TEXT.badCentreId);
    expect(textFieldError('centreId', 'tt-met')).toBeUndefined();
    expect(textFieldError('contactEmail', 'nope')).toBe(WIS2_TEXT.badEmail);
    expect(textFieldError('contactEmail', 'a@b.org')).toBeUndefined();
    expect(textFieldError('country', '  ')).toBeUndefined();
    expect(textFieldError('country', 'x'.repeat(81))).toBe(
      'Use 80 characters or fewer.',
    );
    expect(textFieldError('centreName', 'Met')).toBeUndefined();
  });

  it('validates a draft and finds the first error', () => {
    const draft = {
      ...draftFromSetup(makeWis2Setup()),
      catalogueTitle: 'x'.repeat(201),
      centreId: 'Bad',
      stationList: '',
    };
    const errors = validateDraft(draft);
    expect(Object.keys(errors)).toEqual(['centreId', 'catalogueTitle', 'stationList']);
    expect(firstErrorField(errors)).toBe('centreId');
    expect(firstErrorField({})).toBeUndefined();
    expect(
      validateDraft({ ...draft, stationsMode: 'all' }).stationList,
    ).toBeUndefined();
    expect(validateDraft(draftFromSetup(makeWis2Setup()))).toEqual({});
  });

  it('builds the PATCH body with only editable fields', () => {
    const draft = {
      ...draftFromSetup(makeWis2Setup()),
      centreName: ' Met ',
      stationList: 'ttpp tapa',
      catalogueDescription: ' d ',
    };
    expect(draftToEdit(draft)).toEqual({
      centre_name: 'Met',
      country: 'Trinidad and Tobago',
      centre_id: 'tt-met',
      contact_email: 'wis2@met.example',
      publish: {
        products: ['metar_speci', 'taf'],
        format: 'iwxxm_tac',
        stations: ['TTPP', 'TAPA'],
      },
      catalogue: { title: '', data_policy: 'recommended', description: 'd' },
    });
    expect(draftToEdit({ ...draft, stationsMode: 'all' }).publish.stations).toBe('all');
  });

  it('detects changes', () => {
    const saved = draftFromSetup(makeWis2Setup());
    expect(isDraftChanged(saved, { ...saved })).toBe(false);
    expect(isDraftChanged({ ...saved, country: 'X' }, saved)).toBe(true);
  });

  it('toggles products in page order', () => {
    expect(toggleProduct(['taf'], 'metar_speci', true)).toEqual(['metar_speci', 'taf']);
    expect(toggleProduct(['metar_speci', 'taf'], 'taf', false)).toEqual([
      'metar_speci',
    ]);
  });
});
