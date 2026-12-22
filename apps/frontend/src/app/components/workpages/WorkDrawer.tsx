/**
 * Side drawer from the design: 400px from the right over a dimmed page,
 * with a title and a close button. Focus stays inside; Escape closes.
 * [Corpus: ui-style §Drawers] [Corpus: fr FR-085]
 */
import * as Dialog from '@radix-ui/react-dialog';
import { useLayoutEffect, useRef, type ReactNode } from 'react';

import { WORK_COPY } from '@/utils/workPagesCopy';
import { closeOnEscape } from './drawerKeys';
import { WorkIcon } from './WorkIcons';

/**
 * Props for {@link WorkDrawer}.
 * @example
 * // <WorkDrawer {...props} />
 */
export interface WorkDrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  testId: string;
  children: ReactNode;
}

/**
 * Drawer with a title and its content.
 * @example
 * // <WorkDrawer open title="Recent work" onClose={() => {}} testId="x">…</WorkDrawer>
 */
export function WorkDrawer({
  open,
  onClose,
  title,
  testId,
  children,
}: WorkDrawerProps) {
  // The drawer opens from page state, not a Radix trigger, so it keeps its own
  // opener to give focus back on close (ADV-FE-08). A layout effect runs before
  // Radix moves focus into the drawer.
  const opener = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (open) {
      opener.current = document.activeElement as HTMLElement | null;
    }
  }, [open]);
  return (
    <Dialog.Root open={open} onOpenChange={() => onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="wp-drawer-overlay" />
        <Dialog.Content
          className="wp-drawer wp-page"
          data-testid={testId}
          aria-describedby={undefined}
          onKeyDown={closeOnEscape(onClose)}
          onCloseAutoFocus={(event) => {
            if (opener.current?.isConnected) {
              event.preventDefault();
              opener.current.focus();
            }
          }}
        >
          <div className="wp-drawer__head">
            <Dialog.Title className="wp-drawer__title">{title}</Dialog.Title>
            <Dialog.Close
              className="wp-icon-btn"
              aria-label={WORK_COPY.close}
              data-testid={`${testId}-close`}
            >
              <WorkIcon name="close" size={18} />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
