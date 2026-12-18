/**
 * Page in the new page frame that is not built yet: a heading and one
 * sentence.
 * [Corpus: tech-spec TR-U07] [Corpus: ui-style §Page frame]
 */

import type { ReactNode } from 'react';

import type { AppView, ShellPrimaryView } from '@/utils/appRoutes';
import {
  SHELL_NAV_LABELS,
  SHELL_PLACEHOLDER_NOTE,
  SHELL_PLACEHOLDER_VIEWS,
} from '@/utils/shellNav';

/**
 * Props for {@link PlaceholderPage}.
 * @example
 * const _ = true;
 */
export interface PlaceholderPageProps {
  /** Page to show. */
  view: ShellPrimaryView;
  /** Content below the heading. */
  children?: ReactNode;
}

/**
 * Heading and one sentence in the new page frame.
 *
 * @param props.view - Page to show
 * @param props.children - Content below the heading
 * @example
 * const _ = true;
 */
export function PlaceholderPage({ view, children }: PlaceholderPageProps) {
  return (
    <main
      className="shell-content--framed"
      data-testid={`${view}-page`}
      aria-labelledby={`${view}-page-title`}
    >
      <div className="min-h-[4rem]">
        <h1
          id={`${view}-page-title`}
          className="m-0 text-2xl leading-[2.286rem] font-medium"
        >
          {SHELL_NAV_LABELS[view]}
        </h1>
        <p className="m-0 leading-[1.429rem] text-muted-foreground">
          {SHELL_PLACEHOLDER_NOTE}
        </p>
      </div>
      {children}
    </main>
  );
}

/**
 * Props for {@link ShellPlaceholderPages}.
 * @example
 * const _ = true;
 */
export interface ShellPlaceholderPagesProps {
  /** Page that is open. */
  view: AppView;
}

/**
 * Render the open page when it is one of the pages that are not built yet.
 *
 * @param props.view - Page that is open
 * @example
 * const _ = true;
 */
export function ShellPlaceholderPages({ view }: ShellPlaceholderPagesProps) {
  const page = SHELL_PLACEHOLDER_VIEWS.find((candidate) => candidate === view);
  return page ? <PlaceholderPage view={page} /> : null;
}
