/**
 * TC-UFB-087 — Fix goes to the part that has the problem, not to a note.
 * [Corpus: tests TC-UFB-087] [Corpus: fr FR-111]
 */
import { expect, it } from 'vitest';

import type { WorkNote } from '@/models/workReport';
import { sampleReport } from '@/test/workSamples';
import type { ReportRow } from '@/utils/convertRows';
import { fixPlace } from './rowLook';

const note = (code: string, level: WorkNote['level'], start?: number): WorkNote => ({
  code,
  level,
  message: code,
  ...(start === undefined ? {} : { start, end: start + 5 }),
});
const placeWith = (notes: WorkNote[]) => {
  const report = sampleReport('r', { complete: false, notes });
  const row: ReportRow = {
    index: 0,
    text: report.tac,
    type: 'SIGMET',
    state: 'converted',
    report,
  };
  return fixPlace(row)?.start;
};

it('AC26 AC43 passes over information', () => {
  const info = note('AREA_READ', 'info', 60);
  const whole = note('TRANSLATION_FAILED', 'warning');
  expect(placeWith([info, whole, note('VALUE_NOT_LISTED', 'warning', 40)])).toBe(40);
  expect(
    placeWith([note('X', 'warning', 9), note('TAC_TEXT_LEFT_OUT', 'warning', 50)]),
  ).toBe(50);
  expect(placeWith([info, whole])).toBe(0);
});
