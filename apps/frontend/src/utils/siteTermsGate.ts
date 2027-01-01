/**
 * Site terms acknowledgement before the first convert action (not app-wide gate).
 */

/**
 * Radix dialog open-change handler: reset acknowledgement UI when the dialog closes.
 * @example
 * const _ = true;
 */
export function onTermsDialogOpenChange(
  next: boolean,
  resetChecked: () => void,
  notifyParent: (open: boolean) => void,
): void {
  if (!next) {
    resetChecked();
  }
  notifyParent(next);
}
