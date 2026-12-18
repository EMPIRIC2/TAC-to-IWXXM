/**
 * Page in the new page frame that is not built yet: a heading and one
 * sentence. Help keeps the current help checklist reachable and Profile
 * keeps Preferences reachable.
 * [Corpus: tech-spec TR-U07] [Corpus: ui-style §Page frame]
 */

import type { ReactNode } from 'react';

import type { AppView, ShellPrimaryView } from '@/utils/appRoutes';
import {
  SHELL_NAV_LABELS,
  SHELL_OPEN_HELP_CHECKLIST_LABEL,
  SHELL_PLACEHOLDER_NOTE,
  SHELL_PLACEHOLDER_VIEWS,
  SHELL_PROFILE_LINK_VIEWS,
} from '@/utils/shellNav';
import { ShellLink } from './ShellLink';
import { Button } from './ui/button';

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
  /** Open a page without a reload. */
  onNavigate: (view: AppView) => void;
  /** Open the help checklist dialog. */
  onOpenHelp: () => void;
}

/**
 * Render the open page when it is one of the pages that are not built yet.
 *
 * @param props.view - Page that is open
 * @param props.onNavigate - Open a page without a reload
 * @param props.onOpenHelp - Open the help checklist dialog
 * @example
 * const _ = true;
 */
export function ShellPlaceholderPages({
  view,
  onNavigate,
  onOpenHelp,
}: ShellPlaceholderPagesProps) {
  const page = SHELL_PLACEHOLDER_VIEWS.find((candidate) => candidate === view);
  if (!page) {
    return null;
  }
  return (
    <PlaceholderPage view={page}>
      {page === 'help' ? (
        <div>
          <Button
            type="button"
            variant="outline"
            data-testid="convert-help-open"
            onClick={onOpenHelp}
          >
            {SHELL_OPEN_HELP_CHECKLIST_LABEL}
          </Button>
        </div>
      ) : null}
      {page === 'profile' ? (
        <ul className="m-0 flex list-none flex-col p-0" data-testid="profile-links">
          {SHELL_PROFILE_LINK_VIEWS.map((target) => (
            <li key={target} className="border-t border-rule">
              <ShellLink
                view={target}
                onNavigate={onNavigate}
                data-testid={
                  target === 'preferences'
                    ? 'workbench-open-preferences'
                    : `profile-open-${target}`
                }
                className="flex min-h-control items-center"
              >
                {SHELL_NAV_LABELS[target]}
              </ShellLink>
            </li>
          ))}
        </ul>
      ) : null}
    </PlaceholderPage>
  );
}
