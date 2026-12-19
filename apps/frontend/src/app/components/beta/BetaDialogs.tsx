/**
 * The two dialog shapes of the Beta pages: a drawer from the right
 * (Station health audit report, incident and schedule forms) and a centred
 * alert (send confirmation, leaving for another website). Radix keeps the
 * focus inside, closes on Escape and gives focus back when it closes.
 * [Corpus: ui-style §Dialogs]
 */

import * as AlertDialog from '@radix-ui/react-alert-dialog';
import * as Dialog from '@radix-ui/react-dialog';
import type { ReactNode } from 'react';

import { BETA_CLOSE_LABEL } from '@/utils/betaPagesCopy';
import { buttonVariants } from '../ui/button';
import { useFocusReturn, whenClosed } from './betaDialogUtils';
import { CloseIcon } from './BetaIcons';

/**
 * Props for {@link BetaDrawer}.
 * @example
 * const _ = true;
 */
export interface BetaDrawerProps {
  /** Whether the drawer is open. */
  open: boolean;
  /** Close the drawer. */
  onClose: () => void;
  /** Title. */
  title: string;
  /** Test id of the drawer. */
  testId: string;
  /** Drawer content. */
  children: ReactNode;
}

/**
 * Panel that slides in from the right over a dimmed page.
 *
 * @param props.open - Whether the drawer is open
 * @param props.onClose - Close the drawer
 * @param props.title - Title
 * @param props.testId - Test id
 * @param props.children - Content
 * @example
 * const _ = true;
 */
export function BetaDrawer({
  open,
  onClose,
  title,
  testId,
  children,
}: BetaDrawerProps) {
  const focusReturn = useFocusReturn();
  return (
    <Dialog.Root open={open} onOpenChange={whenClosed(onClose)}>
      <Dialog.Portal>
        <div className="bp-overlay bp-overlay--drawer">
          <Dialog.Overlay className="bp-overlay__dim" />
          <Dialog.Content
            className="bp-drawer"
            data-testid={testId}
            {...focusReturn}
            aria-describedby={undefined}
          >
            <div className="bp-dialog__hd">
              <Dialog.Title className="bp-dialog__h">{title}</Dialog.Title>
              <Dialog.Close
                className="bp-x"
                aria-label={BETA_CLOSE_LABEL}
                data-testid={`${testId}-close`}
              >
                <CloseIcon />
              </Dialog.Close>
            </div>
            {children}
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/**
 * Props for {@link BetaAlert}.
 * @example
 * const _ = true;
 */
export interface BetaAlertProps {
  /** Whether the alert is open. */
  open: boolean;
  /** Close without acting (Escape, Cancel). */
  onClose: () => void;
  /** Title. */
  title: string;
  /** Sentence under the title. */
  description: ReactNode;
  /** Use the 480px width. */
  narrow?: boolean;
  /** Test id. */
  testId: string;
  /** Content between the sentence and the buttons. */
  children?: ReactNode;
  /** Buttons. Wrap the cancel button in `AlertDialog.Cancel`. */
  actions: ReactNode;
}

/**
 * Centred dialog that asks before something happens.
 *
 * @param props.open - Whether the alert is open
 * @param props.onClose - Close without acting
 * @param props.title - Title
 * @param props.description - Sentence under the title
 * @param props.narrow - Use the 480px width
 * @param props.testId - Test id
 * @param props.children - Extra content
 * @param props.actions - Buttons
 * @example
 * const _ = true;
 */
export function BetaAlert({
  open,
  onClose,
  title,
  description,
  narrow = false,
  testId,
  children,
  actions,
}: BetaAlertProps) {
  const focusReturn = useFocusReturn();
  return (
    <AlertDialog.Root open={open} onOpenChange={whenClosed(onClose)}>
      <AlertDialog.Portal>
        <div className="bp-overlay bp-overlay--alert">
          <AlertDialog.Overlay className="bp-overlay__dim" />
          <AlertDialog.Content
            className={`bp-alert${narrow ? ' bp-alert--narrow' : ''}`}
            data-testid={testId}
            {...focusReturn}
          >
            <AlertDialog.Title className="bp-alert__h">{title}</AlertDialog.Title>
            <AlertDialog.Description className="bp-fg-secondary" style={{ margin: 0 }}>
              {description}
            </AlertDialog.Description>
            {children}
            <div className="bp-btnrow">{actions}</div>
          </AlertDialog.Content>
        </div>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

/** Cancel button wrapper for {@link BetaAlert} actions. */
export const BetaAlertCancel = AlertDialog.Cancel;

/**
 * Props for {@link BetaAlertCancelButton}.
 * @example
 * const _ = true;
 */
export interface BetaAlertCancelButtonProps {
  /** Button text. */
  children: ReactNode;
  /** Test id. */
  testId?: string;
}

/**
 * The cancel button of a {@link BetaAlert}, drawn as the design's outline
 * button. It is Radix's own button (no `asChild`), so Radix can focus it
 * when the alert opens and keep focus inside until it closes.
 *
 * @param props.children - Button text
 * @param props.testId - Test id
 * @example
 * const _ = true;
 */
export function BetaAlertCancelButton({
  children,
  testId,
}: BetaAlertCancelButtonProps) {
  return (
    <AlertDialog.Cancel
      className={buttonVariants({ variant: 'outline' })}
      data-testid={testId}
    >
      {children}
    </AlertDialog.Cancel>
  );
}
