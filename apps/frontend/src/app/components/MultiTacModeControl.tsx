/**
 * Multiple TAC reports toggle (mandatory ==== delineators when on).
 *
 * [Corpus: product §F7] [Corpus: ui-style]
 */

import { MULTI_TAC_MODE_HELP, MULTI_TAC_MODE_LABEL } from '@/utils/multiTacDelineator';

/**
 * Props for the multi-TAC mode control.
 * @example
 * const _ = true;
 */
export interface MultiTacModeControlProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}

/**
 * Toggle multi-TAC operator mode.
 *
 * @example
 * const _ = true;
 */
export function MultiTacModeControl({
  checked,
  onChange,
  disabled = false,
}: MultiTacModeControlProps) {
  return (
    <label
      className="mb-0 flex cursor-pointer items-center gap-2 text-sm text-gray-800 dark:text-gray-200"
      title={MULTI_TAC_MODE_HELP}
    >
      <input
        type="checkbox"
        data-testid="multi-tac-mode-toggle"
        className="h-4 w-4 rounded border-gray-300 text-rose-600 focus:ring-rose-500 disabled:cursor-not-allowed"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="font-medium">{MULTI_TAC_MODE_LABEL}</span>
    </label>
  );
}
