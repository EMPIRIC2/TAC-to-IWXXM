/**
 * Post-convert validity strip aligned with Convert · Lint · Validate outcome.
 *
 * [Corpus: product §F10] [Corpus: ui-style]
 */

import { RESULT_STATUS_VALID } from '@/utils/resultCard';

/**
 * Props for the post-convert validity strip.
 * @example
 * const _ = true;
 */
export interface ConvertValidityStripProps {
  notesCount?: number;
  onNotesClick?: () => void;
  /** When false, strip is hidden (failed outcome). */
  visible?: boolean;
  /** Status label shown in the banner (default Passed). */
  statusLabel?: string;
}

/**
 * Green success banner for a clean IWXXM convert outcome.
 * @example
 * const _ = true;
 */
export function ConvertValidityStrip({
  notesCount = 0,
  onNotesClick,
  visible = true,
  statusLabel = RESULT_STATUS_VALID,
}: ConvertValidityStripProps) {
  if (!visible) {
    return null;
  }
  return (
    <div
      className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md bg-emerald-600 px-4 py-3 text-white"
      data-testid="convert-validity-strip"
      role="status"
    >
      <div className="space-y-1">
        <p className="font-semibold" data-testid="convert-validity-status">
          {statusLabel} — IWXXM ready to send
        </p>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-emerald-50">
          <li>TAC decoded</li>
          <li>Convert {statusLabel.toLowerCase()}</li>
          <li>Log matches status</li>
        </ul>
      </div>
      {notesCount > 0 && onNotesClick ? (
        <button
          type="button"
          className="text-sm font-medium underline underline-offset-2"
          onClick={onNotesClick}
        >
          {notesCount} notes
        </button>
      ) : null}
    </div>
  );
}
