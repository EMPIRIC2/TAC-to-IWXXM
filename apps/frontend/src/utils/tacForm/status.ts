/**
 * Words and marks of the fields, from the answers of the service.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109] [Corpus: api §lint-tac §decode-tac]
 */
import type { components } from '@/generated/openapi';
import { moverOf, type TextPlace } from './diff';

type Issue = components['schemas']['Issue'];
type Segment = components['schemas']['DecodeSegment'];

/**
 * Answers of the service for one report text.
 * @example
 * // { tac: 'METAR TTPP=', issues: [], segments: [] }
 */
export interface TacChecks {
  tac: string;
  issues: Issue[];
  segments: Segment[];
}

/**
 * What stands below a field.
 * @example
 * // { level: 'error', text: "METAR invalid wind token '1012KT'" }
 */
export interface FieldStatus {
  level: 'error' | 'warning' | 'ok';
  text: string;
}

interface Spanned {
  start?: number | null;
  end?: number | null;
}

/** Whether an item of an answer has a place in the text. */
function hasPlace<T extends Spanned>(item: T): item is T & TextPlace {
  return typeof item.start === 'number' && typeof item.end === 'number';
}

/**
 * Answers moved to a newer text. A finding or a word is kept only where the
 * text has not changed; the rest waits for the next answer.
 * @param checks - Answers for an older text
 * @param tac - Text now
 * @example
 * // movedTo(checks, 'METAR TTPP 241200Z=');
 */
export function movedTo(checks: TacChecks, tac: string): TacChecks {
  if (checks.tac === tac) {
    return checks;
  }
  const mover = moverOf(checks.tac, tac);
  const move = <T extends Spanned>(item: T): T[] => {
    const place = hasPlace(item) ? mover(item) : null;
    return place ? [{ ...item, ...place }] : [];
  };
  return {
    tac,
    issues: checks.issues.flatMap(move),
    segments: checks.segments.flatMap(move),
  };
}

/**
 * Words or mark of a field. A finding about the whole report does not mark a
 * field, because the field itself can be right.
 * @param checks - Answers for this text
 * @param field - Place of the field
 * @param value - Place of its words, when a part of the field has none to show
 * @example
 * // statusOf(checks, { start: 19, end: 25 });
 */
export function statusOf(
  checks: TacChecks,
  field: TextPlace,
  value: TextPlace = field,
): FieldStatus | null {
  const isIn = (place: TextPlace) => {
    // The words of the last group can take the equals sign with them.
    const last = checks.tac[place.end] === '=' ? place.end + 1 : place.end;
    return (item: Spanned) =>
      hasPlace(item) &&
      item.start >= place.start &&
      item.start < place.end &&
      item.end <= last;
  };
  const found = checks.issues.filter(isIn(field));
  for (const level of ['error', 'warning'] as const) {
    const issue = found.find((one) => one.severity === level);
    if (issue) {
      return { level, text: issue.message };
    }
  }
  const words = checks.segments
    .filter(isIn(value))
    .map((segment) => segment.explanation.replace(/=$/, ''));
  return words.length > 0 ? { level: 'ok', text: words.join('; ') } : null;
}
