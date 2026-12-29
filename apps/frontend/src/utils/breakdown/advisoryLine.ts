/**
 * One line of an advisory: its label, its value and how a rule reads it.
 * [Corpus: fr FR-108]
 */
import type { RuleContext } from './segment';
import type { Found } from './types';
import type { XmlRegion } from './xmlRegion';
import { anyLeaf, part } from './xmlRegion';
import { NOTES } from './sharedRules';

/**
 * Rule for the lines with one label.
 * @example
 * // const rule = { label: /AREA/, read: () => null };
 */
export interface LineRule {
  label: RegExp;
  /** Null when the value has another form than the rule knows. */
  read: (value: string, context: RuleContext, label: string) => Found | null;
}

/**
 * Rule for a line that the file keeps as text.
 * @example
 * // textLine(/AREA/, (value) => `Region: ${value}`, 'State or region');
 */
export function textLine(
  label: RegExp,
  words: (value: string) => string,
  meaning: string,
): LineRule {
  return {
    label,
    read: (value, { file }) => ({
      words: words(value),
      parts: [
        value === 'NIL'
          ? part(value, 'Nothing to add', null)
          : part(value, meaning, file.take(anyLeaf(value))),
      ],
    }),
  };
}

/** Rule for remarks: text, or an empty element for NIL. */
export const REMARKS_LINE: LineRule = {
  label: /RMK/,
  read: (value, { file }) =>
    value === 'NIL'
      ? {
          words: 'No remarks',
          note: NOTES.empty,
          parts: [
            part(
              value,
              'Nothing to add',
              file.take(/<iwxxm:remarks nilReason="[^"]*"\/>/),
            ),
          ],
        }
      : {
          words: 'Remarks',
          parts: [part(value, 'Kept as written', file.take(anyLeaf(value)))],
        },
};

/**
 * Block of the forecast that a `+6 HR` label names. Lines with the same hour
 * share one block; new hours take the next one.
 * @example
 * // forecastBlock(context, 'iwxxm:forecast');
 */
export function forecastBlock(
  context: RuleContext,
  element: string,
  label: string,
): XmlRegion {
  const hour = /\+\d+/.exec(label)?.[0] ?? label;
  if (!context.hours.has(hour)) {
    context.hours.set(hour, context.file.block(element, context.blocks));
    context.blocks += 1;
  }
  return context.hours.get(hour) as XmlRegion;
}
