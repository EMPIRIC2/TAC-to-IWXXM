/**
 * Restore the page steps from a saved draft: chosen reports, format,
 * overridden heading parts, channel and recipient.
 * [Corpus: fr FR-090..FR-097]
 */

import type { Draft, HeadingField } from './disseminationApi';
import type { HeadingEdits } from './disseminationHeading';
import type { PickReport } from './disseminationReports';

/**
 * Page state taken from a draft.
 * @example
 * const _ = true;
 */
export interface RestoredDraft {
  /** Chosen row ids. */
  picked: string[];
  /** Draft reports that are not in History any more. */
  extra: PickReport[];
  /** Format. */
  format: Draft['format'];
  /** Overridden heading parts. */
  edits: HeadingEdits;
  /** Channel. */
  channel: Draft['channel'];
  /** EDIS contact. */
  contactId: string | null;
  /** WIS2 topic. */
  topic: string | null;
  /** EDIS subject. */
  subject: string;
  /** Draft id, so the next save changes this draft. */
  draftId: string;
  /** Step to open. */
  step: 3;
}

/**
 * Page state from a draft.
 *
 * @param draft - Saved draft
 * @param reports - Report rows from History
 * @returns Page state
 * @example
 * const _ = true;
 */
export function restoreDraft(
  draft: Draft,
  reports: readonly PickReport[],
): RestoredDraft {
  const picked: string[] = [];
  const extra: PickReport[] = [];
  draft.reports.forEach((report, index) => {
    const found = reports.find((row) => row.tac === report.tac);
    if (found) {
      picked.push(found.id);
      return;
    }
    const row = { id: `draft-${draft.id}-${index}`, ...report, passed: true };
    extra.push(row);
    picked.push(row.id);
  });
  const edits: HeadingEdits = {};
  draft.overrides.forEach((field: HeadingField) => {
    edits[field] = draft.heading[field] ?? '';
  });
  return {
    picked,
    extra,
    format: draft.format,
    edits,
    channel: draft.channel,
    contactId: draft.contact_id,
    topic: draft.topic,
    subject: draft.subject ?? '',
    draftId: draft.id,
    step: 3,
  };
}
