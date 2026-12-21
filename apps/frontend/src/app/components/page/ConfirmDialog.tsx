/**
 * Confirmation drawn as the design's alert dialog: a red top edge, the
 * question, what happens, Cancel, and the destructive action.
 * Radix keeps focus inside and Escape cancels. Escape pressed before the
 * Radix layer settles is caught on the content too, as in ui/dialog.tsx (#1805).
 * [Corpus: ui-style §Dialogs] [Corpus: tech-spec TR-U03]
 */

import * as AlertDialogPrimitive from '@radix-ui/react-alert-dialog';
import { useLayoutEffect, useRef } from 'react';

import { Button } from '../ui/button';

/**
 * Props for {@link ConfirmDialog}.
 * @example
 * const _ = true;
 */
export interface ConfirmDialogProps {
  /** Whether it shows. */
  open: boolean;
  /** Open state setter. */
  onOpenChange: (open: boolean) => void;
  /** Question. */
  title: string;
  /** What happens. */
  body: string;
  /** Label of the destructive button. */
  confirmLabel: string;
  /** Label of the cancel button. */
  cancelLabel?: string;
  /** The action was confirmed. */
  onConfirm: () => void;
  /** The action is running. */
  busy?: boolean;
  /** Test id on the dialog; the confirm button gets `-confirm`. */
  testId: string;
}

/**
 * Destructive-action confirmation.
 *
 * @param props - See {@link ConfirmDialogProps}
 * @example
 * const _ = true;
 */
export function ConfirmDialog(props: ConfirmDialogProps) {
  // The dialog has no Radix trigger, so remember what had focus and give it back.
  const returnTo = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (props.open) {
      returnTo.current = document.activeElement as HTMLElement | null;
    }
  }, [props.open]);
  return (
    <AlertDialogPrimitive.Root open={props.open} onOpenChange={props.onOpenChange}>
      <AlertDialogPrimitive.Portal>
        <div className="pg-modal">
          <AlertDialogPrimitive.Overlay className="pg-modal-scrim" />
          <AlertDialogPrimitive.Content
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              returnTo.current?.focus();
            }}
            onKeyDown={(event) => {
              // Radix's own handler claims the key once its layer is registered.
              if (event.key === 'Escape' && !event.nativeEvent.defaultPrevented) {
                event.preventDefault();
                props.onOpenChange(false);
              }
            }}
            className="pg-modal-box"
            data-testid={props.testId}
          >
            <AlertDialogPrimitive.Title className="pg-modal-title">
              {props.title}
            </AlertDialogPrimitive.Title>
            <AlertDialogPrimitive.Description className="pg-secondary pg-m0">
              {props.body}
            </AlertDialogPrimitive.Description>
            <div className="pg-modal-actions">
              <AlertDialogPrimitive.Cancel asChild>
                <Button type="button" variant="outline">
                  {props.cancelLabel ?? 'Cancel'}
                </Button>
              </AlertDialogPrimitive.Cancel>
              <Button
                type="button"
                variant="outline"
                className="pg-btn-solid-danger"
                disabled={props.busy}
                data-testid={`${props.testId}-confirm`}
                onClick={props.onConfirm}
              >
                {props.confirmLabel}
              </Button>
            </div>
          </AlertDialogPrimitive.Content>
        </div>
      </AlertDialogPrimitive.Portal>
    </AlertDialogPrimitive.Root>
  );
}
