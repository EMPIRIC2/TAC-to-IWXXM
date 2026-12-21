/**
 * Operator-visible copy catalog part 4: UI redesign phase 3 (Rule catalogs,
 * Code names, Help, Preferences, Profile, Sign in, Privacy, consent banner).
 * [Corpus: doc-standards] [Corpus: ui-style]
 */
import type { OperatorVisibleCopyEntry } from '@/models/operatorCopy';
import { HELP_COPY, HELP_SECTIONS, helpLineText } from './helpPageCopy';
import {
  CONSENT_COPY,
  ERRORS_COLLECTED,
  ESSENTIAL_COLLECTED,
  PRIVACY_COPY,
  USAGE_COLLECTED,
} from './privacyPageCopy';
import { PROFILE_COPY } from './profilePageCopy';
import { NO_EXAMPLE, RULE_FAMILIES, RULE_LEVEL_TEXT } from './rulesCatalogModel';

/**
 * Entries from a flat copy object.
 */
function fromObject(
  prefix: string,
  copy: Record<string, string>,
): OperatorVisibleCopyEntry[] {
  return Object.entries(copy).map(([key, text]) => ({ id: `${prefix}.${key}`, text }));
}

/**
 * Phase 3 page copy.
 * @example
 * const _ = true;
 */
export function collectPhase3Copy(): OperatorVisibleCopyEntry[] {
  return [
    ...fromObject('help', HELP_COPY),
    ...HELP_SECTIONS.flatMap((section) => [
      { id: `help.${section.id}.label`, text: section.label },
      { id: `help.${section.id}.answer`, text: section.answer },
      ...section.lines.map((line, index) => ({
        id: `help.${section.id}.line.${index}`,
        text: helpLineText(line),
      })),
    ]),
    ...fromObject('consent', CONSENT_COPY),
    ...fromObject('privacy', PRIVACY_COPY),
    ...[...USAGE_COLLECTED, ...ERRORS_COLLECTED, ...ESSENTIAL_COLLECTED].map(
      (row, index) => ({
        id: `privacy.collected.${index}`,
        text: `${row.term}: ${row.detail}`,
      }),
    ),
    ...fromObject('profile', PROFILE_COPY),
    { id: 'rules.no-example', text: NO_EXAMPLE },
    ...RULE_FAMILIES.map((family) => ({
      id: `rules.family.${family.id}`,
      text: family.label,
    })),
    ...Object.entries(RULE_LEVEL_TEXT).flatMap(([level, value]) =>
      fromObject(`rules.level.${level}`, value),
    ),
  ];
}
