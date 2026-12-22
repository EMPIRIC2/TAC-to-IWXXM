/**
 * Helpers for the Beta dialogs.
 * [Corpus: ui-style §Dialogs]
 */

import { useRef } from 'react';

/**
 * Turn Radix's open-change callback into a close callback.
 *
 * @param onClose - Called when the dialog asks to close
 * @returns Open-change handler
 * @example
 * const _ = true;
 */
export function whenClosed(onClose: () => void): (open: boolean) => void {
  return (open) => {
    if (!open) {
      onClose();
    }
  };
}

/**
 * Handlers that give focus back to the control that had it when a dialog
 * opened. Radix cannot do this itself when the dialog has no Trigger, as
 * on the Beta pages, so focus would fall to the page body.
 * @example
 * const _ = true;
 */
export interface FocusReturnHandlers {
  /** Remember the focused control (Radix calls this before it moves focus). */
  onOpenAutoFocus: () => void;
  /** Focus the remembered control again, if it is still on the page. */
  onCloseAutoFocus: (event: Event) => void;
}

/**
 * Keep focus return for one dialog.
 *
 * @returns Handlers for the Radix Content element
 * @example
 * const _ = true;
 */
export function useFocusReturn(): FocusReturnHandlers {
  const opener = useRef<HTMLElement | null>(null);
  return {
    onOpenAutoFocus: () => {
      opener.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    },
    onCloseAutoFocus: (event) => {
      const target = opener.current;
      opener.current = null;
      if (target && target.isConnected) {
        event.preventDefault();
        target.focus();
      }
    },
  };
}
