/**
 * Type `OperatorInputMode`.
 * @example
 * const _ = true;
 */
export type OperatorInputMode =
  | 'tac'
  | 'ahl_bulletin'
  | 'collect_iwxxm'
  | 'validate_iwxxm';

/**
 * Detect IWXXM COLLECT / collection wrapper XML.
 *
 * @param text - Raw text or XML
 * @example
 * const _ = true;
 */
export function looksLikeCollectIwxxm(text: string): boolean {
  const head = text.slice(0, 4000).toLowerCase();
  return (
    head.includes('collect') &&
    (head.includes('iwxxm') ||
      head.includes('meteorologicalbulletin') ||
      head.includes('<collect'))
  );
}

/**
 * Detect a standalone IWXXM document (not a COLLECT wrapper) for validate-only mode.
 *
 * @param text - Raw XML text
 * @example
 * const _ = true;
 */
export function looksLikeIwxxmDocument(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed.startsWith('<')) {
    return false;
  }
  if (looksLikeCollectIwxxm(trimmed)) {
    return false;
  }
  const head = trimmed.slice(0, 4000).toLowerCase();
  return head.includes('iwxxm');
}
