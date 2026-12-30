/**
 * Text that stays as the operator types it while the report holds a tidy copy,
 * like corners on separate lines.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import { useState } from 'react';

/**
 * Text of an input, and what to do with each new text.
 * @example
 * // const { text, onText }: DraftText = useDraft(shown, tidy, write);
 */
export interface DraftText {
  text: string;
  onText: (next: string) => void;
}

/**
 * Keep the typed text while it still says the same as the report.
 * @param shown - Text of the report
 * @param tidy - What the report makes of a typed text, as it is shown
 * @param write - Puts a typed text in the report
 * @example
 * // const draft = useDraft('N12 W060', (text) => text.trim(), save);
 */
export function useDraft(
  shown: string,
  tidy: (text: string) => string,
  write: (text: string) => void,
): DraftText {
  const [draft, setDraft] = useState<string | null>(null);
  return {
    text: draft !== null && tidy(draft) === shown ? draft : shown,
    onText: (next) => {
      setDraft(next);
      write(next);
    },
  };
}
