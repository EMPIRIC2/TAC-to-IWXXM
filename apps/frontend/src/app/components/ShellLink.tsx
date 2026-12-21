/**
 * In-app link: a real `href` for crawlers and "open in new tab", with a
 * click that changes the page without a reload.
 * [Corpus: system-spec §Page URLs]
 */

import type { AnchorHTMLAttributes, MouseEvent } from 'react';

import { pathForView, type AppView } from '@/utils/appRoutes';

/**
 * Props for {@link ShellLink}.
 * @example
 * const _ = true;
 */
export interface ShellLinkProps extends Omit<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  'href' | 'onClick'
> {
  /** Page to open. */
  view: AppView;
  /** Open a page without a reload. */
  onNavigate: (view: AppView) => void;
}

/**
 * True when the click asks the browser for a new tab or window, so the
 * link's own `href` must do the work.
 */
function opensInNewContext(event: MouseEvent): boolean {
  return event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
}

/**
 * Link to a page of the app.
 *
 * @param props.view - Page to open
 * @param props.onNavigate - Open a page without a reload
 * @example
 * const _ = true;
 */
export function ShellLink({ view, onNavigate, children, ...rest }: ShellLinkProps) {
  return (
    <a
      {...rest}
      href={pathForView(view) as string}
      onClick={(event) => {
        if (opensInNewContext(event)) {
          return;
        }
        event.preventDefault();
        onNavigate(view);
      }}
    >
      {children}
    </a>
  );
}
