/**
 * TC-UFB-086 — reports of a pasted WMO bulletin that has its type word once.
 * [Corpus: tests TC-UFB-086] [Corpus: fr FR-111]
 */
import { expect, it } from 'vitest';

import { fromBulletin } from './reportList';

const A = 'TTPP 241200Z 10012KT 9999 FEW020 31/24 Q1013=';
const B = A.replace('TTPP', 'TBPB');

it.each([
  [
    'gives each report its word',
    `SATT31 TTPP 241200\nMETAR\n${A}\n${B}`,
    `METAR\n${A}\nMETAR ${B}`,
  ],
  [
    'word on the first line of a report',
    `SATT31 TTPP 241200\nMETAR ${A}\n${B}`,
    `METAR ${A}\nMETAR ${B}`,
  ],
  [
    'words that are there',
    `SATT31 TTPP 241200\nMETAR ${A}\nSPECI ${B}`,
    `METAR ${A}\nSPECI ${B}`,
  ],
  ['a text without a heading', `METAR ${A}\n${B}`, `METAR ${A}\n${B}`],
  ['one report', `SATT31 TTPP 241200\nMETAR ${A}`, `METAR ${A}`],
])('AC10 AC21 %s', (_, text, expected) => {
  expect(fromBulletin(text)).toBe(expected);
});
