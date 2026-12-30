/**
 * TC-VAL-STRICT-009: the headline says "Passed" only when XSD and Schematron
 * both ran in full. A skipped check or unevaluated rules change the title
 * on Convert and on Results.
 * TC-VAL-STRICT-024: a lost part of the TAC also changes it.
 * [Corpus: fr FR-085 FR-087] [Corpus: ui-style] [Corpus: tests TC-VAL-STRICT-009 TC-VAL-STRICT-024]
 */
import { describe, expect, it } from 'vitest';

import type { StepState, WorkReport } from '@/models/workReport';
import { sampleReport } from '@/test/workSamples';
import { passedSub, validTitle } from '@/utils/workPagesCopy';
import { resultStrip, validHeadline } from '../convert/convertResultModel';
import { resultsStrip } from './resultsModel';

/** Strip of Convert for one report. */
const convertStrip = (one: WorkReport) =>
  resultStrip([
    { index: 0, text: one.tac, type: 'METAR', state: 'converted', report: one },
  ]);

function report(xsd: StepState, schematron: StepState, unchecked?: number) {
  return sampleReport('a', {
    notes: [],
    validation: { state: 'passed', xsd, schematron, messages: [], unchecked },
  });
}

describe('TC-VAL-STRICT-009 valid headline', () => {
  it('says Passed when both checks ran in full', () => {
    expect(validHeadline(report('passed', 'passed', 0))).toEqual({
      tone: 'success',
      title: 'Passed — IWXXM ready to send',
    });
    // A report saved before the count existed reads as fully checked.
    expect(validHeadline(report('passed', 'passed')).tone).toBe('success');
    expect(convertStrip(report('passed', 'passed', 0))).toMatchObject({
      tone: 'success',
      icon: 'check',
      sub: 'XSD and Schematron passed · 0 notes',
    });
  });

  it('names the checks that did not run', () => {
    expect(validHeadline(report('skipped', 'skipped'))).toEqual({
      tone: 'info',
      title: 'Not fully checked — XSD and Schematron did not run',
    });
    expect(validHeadline(report('passed', 'skipped')).title).toBe(
      'Not fully checked — Schematron did not run',
    );
    expect(validHeadline(report('skipped', 'passed')).title).toBe(
      'Not fully checked — XSD did not run',
    );
    const strip = convertStrip(report('passed', 'skipped'));
    expect(strip.icon).toBe('alert');
    expect(strip.title).not.toContain('ready to send');
    expect(resultsStrip(report('passed', 'skipped'))).toEqual({
      tone: 'info',
      title: 'Not fully checked — Schematron did not run',
      sub: 'Checks passed (1 skipped on this server) · 0 notes',
    });
  });

  it('counts the Schematron rules that were not evaluated', () => {
    expect(validHeadline(report('passed', 'passed', 8))).toEqual({
      tone: 'info',
      title: 'Partly checked — 8 Schematron rules not evaluated',
    });
    expect(validTitle([], 1)).toBe('Partly checked — 1 Schematron rule not evaluated');
    expect(resultsStrip(report('passed', 'passed', 8)).sub).toBe(
      'No errors in the rules that ran · 0 notes',
    );
    expect(convertStrip(report('passed', 'passed', 8))).toMatchObject({
      tone: 'info',
      icon: 'alert',
      sub: 'No errors in the rules that ran · 0 notes',
    });
    // A skipped check outranks the rule count.
    expect(passedSub(2, 1, 8)).toBe(
      'Checks passed (1 skipped on this server) · 2 notes',
    );
    expect(validTitle(['Schematron'], 8)).toContain('did not run');
  });
});

describe('TC-VAL-STRICT-024 lost part of the TAC', () => {
  const title = 'Not complete — part of the report is not in the IWXXM';

  it('does not say Passed, although XSD and Schematron passed', () => {
    const lost = { ...report('passed', 'passed', 0), complete: false };
    expect(validHeadline(lost)).toEqual({ tone: 'info', title });
    expect(convertStrip(lost)).toMatchObject({ tone: 'info', icon: 'alert', title });
    expect(resultsStrip(lost)).toEqual({
      tone: 'info',
      title,
      sub: 'XSD and Schematron passed · 0 notes',
    });
  });

  it('comes before a check that did not run', () => {
    expect(validTitle(['Schematron'], 8, false)).toBe(title);
  });

  it('says Passed when the server says complete', () => {
    const whole = { ...report('passed', 'passed', 0), complete: true };
    expect(validHeadline(whole).title).toBe('Passed — IWXXM ready to send');
  });
});
