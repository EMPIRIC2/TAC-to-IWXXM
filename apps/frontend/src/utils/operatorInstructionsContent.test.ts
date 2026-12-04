/**
 * Operator Help instruction content — success / mutation / failure / validation.
 *
 * [Corpus: journeys §UJ-054 §UJ-088] [Corpus: tests]
 */

import { describe, expect, it } from 'vitest';

import { findInternalDocRefs } from './internalDocRefGuard';
import {
  REQUIRED_OPERATOR_INSTRUCTION_IDS,
  collectOperatorInstructionCopy,
  getOperatorInstructionSection,
  listOperatorInstructionIds,
  OPERATOR_INSTRUCTION_SECTIONS,
  type OperatorInstructionSectionId,
} from './operatorInstructionsContent';

describe('operatorInstructionsContent', () => {
  it('S: lists every required Help section (content visible catalog)', () => {
    const ids = listOperatorInstructionIds();
    for (const required of REQUIRED_OPERATOR_INSTRUCTION_IDS) {
      expect(ids).toContain(required);
      const section = getOperatorInstructionSection(required);
      expect(section).toBeDefined();
      expect(section!.title.length).toBeGreaterThan(0);
      expect(section!.body.length).toBeGreaterThan(0);
    }
  });

  it('V+: required topics present with expected keywords', () => {
    const soft = getOperatorInstructionSection('soft-preview')!;
    expect(soft.body.join(' ')).toMatch(/not.*publish|guidance only/i);

    const convert = getOperatorInstructionSection('convert-vs-validate')!;
    expect(convert.body.join(' ')).toMatch(/Validate IWXXM/i);
    expect(convert.body.join(' ')).toMatch(/TAC/i);

    const paste = getOperatorInstructionSection('paste-tac')!;
    expect(paste.body.join(' ')).toMatch(/heading|AHL|SAXX/i);

    const product = getOperatorInstructionSection('product-pick')!;
    expect(product.body.join(' ')).toMatch(/product type/i);

    const bulletin = getOperatorInstructionSection('bulletin-date')!;
    expect(bulletin.body.join(' ')).toMatch(/bulletin_date|YYYY-MM-DD/i);

    const pitfalls = getOperatorInstructionSection('caribbean-pitfalls')!;
    expect(pitfalls.body.join(' ')).toMatch(/annex3|RMK/i);
    expect(pitfalls.body.join(' ')).toMatch(
      /OUTPUT_VALIDATION_WARNING|validation warns/i,
    );
  });

  it('V−: unknown section id is rejected (fail-closed lookup)', () => {
    const missing = getOperatorInstructionSection(
      'missing-section' as OperatorInstructionSectionId,
    );
    expect(missing).toBeUndefined();
  });

  it('F: missing required section fails closed against the required list', () => {
    const present = new Set(listOperatorInstructionIds());
    const absent = REQUIRED_OPERATOR_INSTRUCTION_IDS.filter((id) => !present.has(id));
    expect(absent).toEqual([]);
    // Opposite: a synthetic required id that is not in the catalog must fail.
    expect(present.has('not-a-real-section' as OperatorInstructionSectionId)).toBe(
      false,
    );
  });

  it('M: section catalog update keeps ids unique (create-style add must not collide)', () => {
    const ids = listOperatorInstructionIds();
    expect(new Set(ids).size).toBe(ids.length);
    expect(OPERATOR_INSTRUCTION_SECTIONS.length).toBe(
      REQUIRED_OPERATOR_INSTRUCTION_IDS.length,
    );
  });

  it('operator Help copy passes internal-doc-ref guard', () => {
    const leaks: string[] = [];
    for (const { id, text } of collectOperatorInstructionCopy()) {
      const hits = findInternalDocRefs(text);
      if (hits.length > 0) {
        leaks.push(`${id}: ${hits.map((h) => `${h.name}=${h.token}`).join(', ')}`);
      }
    }
    expect(leaks, leaks.join('\n')).toEqual([]);
  });

  it('M/V+: collectOperatorInstructionCopy keeps stable ids and full section bodies', () => {
    const entries = collectOperatorInstructionCopy();
    const ids = entries.map((e) => e.id);
    expect(ids).toContain('help.dialog-title');
    expect(ids).toContain('help.dialog-intro');
    expect(ids).toContain('help.one-pager-link-label');
    expect(ids).toContain('help.got-it-label');
    for (const section of OPERATOR_INSTRUCTION_SECTIONS) {
      expect(ids).toContain(`help.section.${section.id}.title`);
      section.body.forEach((_, index) => {
        expect(ids).toContain(`help.section.${section.id}.body.${index}`);
      });
    }
    const expectedCount =
      4 +
      OPERATOR_INSTRUCTION_SECTIONS.reduce(
        (sum, section) => sum + 1 + section.body.length,
        0,
      );
    expect(entries).toHaveLength(expectedCount);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
