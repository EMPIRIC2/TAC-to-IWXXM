/**
 * Value lists of the form, and what a picked or typed value writes.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import lists from '@/data/fieldChoices.json';
import { CHANGE_WORDS } from '../convertFormCopy';
import { INTENSITY_WORDS, STATUS_WORDS } from '../convertHazardCopy';
import { changeKind, typeValue, type FormState } from './actions';
import { CHANGE_KINDS } from './changes';
import { hazardChoices } from './hazard';
import { changeHazard } from './hazardActions';
import type { FormReportType, HazardReportType } from './types';
import { pathOf } from './types';

interface ListedValue {
  code: string;
  words: string;
}

const fromWords = (words: Record<string, string>): ListedValue[] =>
  Object.entries(words).map(([code, text]) => ({ code, words: text }));

const KINDS = CHANGE_KINDS.map((code) => ({
  code,
  words: CHANGE_WORDS[code] as string,
}));
const INTENSITY = fromWords(INTENSITY_WORDS);

const LISTS: Record<string, readonly ListedValue[] | undefined> = {
  kind: KINDS,
  stat: fromWords(STATUS_WORDS),
  chg: INTENSITY,
  cause: lists.visibilityCause,
  'INTST CHANGE': INTENSITY,
  'SWX EFFECT': lists.spaceWeatherEffect,
  'CURRENT COLOUR CODE': lists.colourCode,
  'PREVIOUS COLOUR CODE': lists.colourCode,
};

/** Strengths of space weather. */
export const STRENGTH_CHOICES: readonly ListedValue[] = lists.spaceWeatherStrength;

/**
 * Official values of a field, or null for a text field.
 * @param type - Report type
 * @param id - Field
 * @example
 * // choicesOf('SIGMET', 'phen')?.length; // 17
 */
export function choicesOf(
  type: FormReportType,
  id: string,
): readonly ListedValue[] | null {
  const { name } = pathOf(id);
  return name === 'phen'
    ? hazardChoices(type as HazardReportType)
    : (LISTS[name] ?? null);
}

/**
 * Write a value from a list, or a typed one.
 * @param state - Form state
 * @param id - Field
 * @param value - New value
 * @example
 * // writeChoice(state, 'stat', 'FCST').tac;
 */
export function writeChoice(state: FormState, id: string, value: string): FormState {
  const { row, name } = pathOf(id);
  if (name === 'kind') {
    return changeKind(state, row as number, value);
  }
  return name === 'phen' ? changeHazard(state, value) : typeValue(state, id, value);
}
