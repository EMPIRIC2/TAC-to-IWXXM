/**
 * Single Keep Remarks control — leftover TAC + national remarks wire flags.
 * [Corpus: product] · EV-live-iwxxm-remarks-ux Issue D
 */

export const KEEP_REMARKS_LABEL = 'Keep Remarks';

export const KEEP_REMARKS_HELP =
  'When on, leftover TAC that could not be decoded is kept in remarks when the profile supports that, and national remarks after RMK/RMKS stay in the IWXXM result. When off, both are omitted.';

/**
 * Type `KeepRemarksControlProps`.
 * @example
 * const _ = true;
 */
export interface KeepRemarksControlProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}

/**
 * Toggle Keep Remarks (both leftover TAC and national remarks wire flags).
 * @example
 * const _ = true;
 */
export function KeepRemarksControl({
  checked,
  onChange,
  disabled = false,
}: KeepRemarksControlProps) {
  return (
    <label
      className="mb-0 flex cursor-pointer items-center gap-2 text-sm text-gray-800 dark:text-gray-200"
      title={KEEP_REMARKS_HELP}
      data-testid="keep-remarks-toggle-label"
    >
      <input
        type="checkbox"
        data-testid="keep-remarks-toggle"
        className="h-4 w-4 rounded border-gray-300 text-rose-600 focus:ring-rose-500"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="font-medium">{KEEP_REMARKS_LABEL}</span>
    </label>
  );
}
