/**
 * TC-UFB-077 — words of the result strip and of each row.
 * [Corpus: tests TC-UFB-077] [Corpus: fr FR-085]
 */
import { describe, expect, it } from 'vitest';

import type { ValidationResult, WorkReport } from '@/models/workReport';
import { sampleReport } from '@/test/workSamples';
import type { ReportRow, RowState } from '@/utils/convertRows';
import { leastChecked, resultStrip } from './convertResultModel';
import { fixPlace, rowLook } from './rowLook';

const checked = (more: Partial<ValidationResult> = {}): ValidationResult => ({
  state: 'passed',
  xsd: 'passed',
  schematron: 'passed',
  messages: [],
  ...more,
});
const row = (
  index: number,
  state: RowState,
  extra: Partial<WorkReport> | null = {},
): ReportRow => {
  const report = extra && sampleReport(`r${index}`, extra);
  return { index, text: 'METAR TTPP 111800Z=', type: 'METAR', state, report };
};
const passed = { validation: checked() };

describe('resultStrip', () => {
  it('says how far a run is', () => {
    expect(resultStrip([row(0, 'working', null)]).title).toBe('Converting');
    expect(resultStrip([row(0, 'converted'), row(1, 'working', null)]).title).toBe(
      'Converting report 2 of 2',
    );
  });

  it('counts several reports', () => {
    const two = [row(0, 'converted'), row(1, 'converted')];
    expect(resultStrip(two)).toMatchObject({
      tone: 'info',
      title: 'All 2 converted. IWXXM is not validated yet',
    });
    expect(
      resultStrip([...two, row(2, 'failed', { outcome: 'failed' })]),
    ).toMatchObject({
      tone: 'warning',
      title: '2 of 3 converted. 1 needs fixing',
    });
    expect(
      resultStrip([row(0, 'converted', passed), row(1, 'converted', passed)]),
    ).toEqual({
      tone: 'success',
      title: 'All 2 passed. IWXXM ready to send',
      sub: '',
      icon: 'check',
    });
  });

  it('never calls a file ready when a check did not run', () => {
    const skipped = { validation: checked({ schematron: 'skipped' }) };
    const strip = resultStrip([
      row(0, 'converted', passed),
      row(1, 'converted', skipped),
    ]);
    expect(strip).toMatchObject({
      tone: 'info',
      title: 'Not fully checked — Schematron did not run',
    });
  });

  it('names each check that did not run', () => {
    const none = { validation: checked({ xsd: 'skipped', schematron: 'skipped' }) };
    expect(resultStrip([row(0, 'converted', none)]).title).toBe(
      'Not fully checked — XSD and Schematron did not run',
    );
  });

  it('has words for a failure without a message', () => {
    const failed = { validation: checked({ state: 'failed', xsd: 'failed' }) };
    expect(resultStrip([row(0, 'converted', failed)])).toMatchObject({
      tone: 'error',
      sub: 'Validation failed',
    });
  });

  it('says when no report has a result for its text', () => {
    expect(resultStrip([row(0, 'failed', { outcome: 'failed' })]).tone).toBe('error');
    expect(resultStrip([row(0, 'changed')])).toMatchObject({
      tone: 'info',
      title: 'Changed',
      sub: 'Convert again to update it',
    });
  });
});

describe('leastChecked', () => {
  it('gives a failed file, else one that waits, else the first', () => {
    const good = sampleReport('good', passed);
    const open = sampleReport('open');
    const bad = sampleReport('bad', { validation: checked({ state: 'failed' }) });
    expect(leastChecked([good, open, bad]).id).toBe('bad');
    expect(leastChecked([good, open]).id).toBe('open');
    expect(leastChecked([good]).id).toBe('good');
  });
});

describe('rowLook', () => {
  it('has the first problem of a failed report, with or without its place', () => {
    const failed = { outcome: 'failed' as const, xml: null };
    expect(rowLook(row(0, 'failed', { ...failed, failure: 'bad heading' })).note).toBe(
      'bad heading',
    );
    expect(rowLook(row(0, 'failed', failed)).note).toBe(
      'The service refused the request.',
    );
  });

  it('has the first message of a file that is not valid', () => {
    const invalid = (messages: string[]) =>
      rowLook(
        row(0, 'converted', { validation: checked({ state: 'failed', messages }) }),
      );
    expect(invalid(['bad element'])).toMatchObject({
      tone: 'warning',
      note: 'bad element',
    });
    expect(invalid([]).note).toBe('Validation failed');
  });

  it('says that a file is not complete when the service names no part', () => {
    const note = { code: 'OTHER', message: 'x', level: 'warning' as const };
    const lost = row(0, 'converted', { complete: false, notes: [note] });
    expect(rowLook(lost)).toMatchObject({
      tag: 'Converted',
      note: 'Not complete — part of the report is not in the IWXXM',
    });
    // Without a place, Fix opens the form at its start.
    expect(fixPlace(lost)).toEqual({ code: null, start: 0, end: 0 });
    const placed = { ...note, start: 6, end: 10 };
    expect(fixPlace(row(0, 'converted', { complete: false, notes: [placed] }))).toEqual(
      {
        code: null,
        start: 6,
        end: 10,
      },
    );
  });

  it('a left-out part without a place is not counted', () => {
    const note = { code: 'TAC_TEXT_LEFT_OUT', message: 'x', level: 'warning' as const };
    const lost = row(0, 'converted', { complete: false, notes: [note] });
    expect(rowLook(lost).tag).toBe('Converted');
  });

  it('a report that waits or has changed has nothing to fix', () => {
    expect(rowLook(row(0, 'idle', null)).tag).toBe('Not started');
    expect(fixPlace(row(0, 'changed'))).toBeNull();
    expect(fixPlace(row(0, 'waiting', null))).toBeNull();
  });
});
