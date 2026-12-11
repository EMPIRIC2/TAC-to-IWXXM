/* eslint-disable react-refresh/only-export-components */
/**
 * Primary operator shell navigation — Convert, History, Rule catalogs,
 * Code names, Glossary, Live map (beta), Station health (beta).
 *
 * Each tab is a link with its own URL (`appRoutes`), so crawlers and
 * "open in new tab" work. [Corpus: system-spec §Page URLs]
 *
 * Preferences is a brand-banner page entry, not a peer tab.
 * Live map and Station health sit rightmost with Beta badges.
 * [Corpus: ui-style UX-2026-12-02-prefs-banner-cog]
 * [Corpus: ui-style UX-2026-12-04-beta-nav-live-map-station-health]
 * [Corpus: product §F37/F39]
 */

import type { MouseEvent } from 'react';

import { pathForView } from '@/utils/appRoutes';
import { DECODE_VISUALS_TITLE } from '@/utils/decodeVisualsCopy';
import { shellFrameClass, useLiveConvertLayout } from '@/utils/liveConvertLayout';
import { BetaBadge } from './BetaBadge';

/**
 * Type `ShellPrimaryView`.
 * @example
 * const _ = true;
 */
export type ShellPrimaryView =
  | 'converter'
  | 'visuals'
  | 'history'
  | 'catalog'
  | 'dictionary'
  | 'glossary'
  | 'preferences'
  | 'stations';

export const SHELL_NAV_LABELS = {
  converter: 'Convert',
  visuals: DECODE_VISUALS_TITLE,
  history: 'History',
  catalog: 'Rule catalogs',
  dictionary: 'Code names',
  glossary: 'Glossary',
  preferences: 'Preferences',
  stations: 'Station health',
} as const;

/** Views that show a Beta badge on the primary tab. */
export const SHELL_NAV_BETA_VIEWS = new Set<ShellPrimaryView>(['visuals', 'stations']);

interface AppShellNavProps {
  /**
   * Active primary view. Preferences yields no selected tab (not in the strip).
   * Null/non-tab views also leave every tab unselected.
   */
  activeView: ShellPrimaryView | null;
  /** Navigate to another primary shell view. */
  onNavigate: (view: ShellPrimaryView) => void;
}

/**
 * Peer tabs only — Preferences is not listed (brand-banner entry).
 * Live map + Station health are rightmost (beta surfaces).
 */
export const SHELL_NAV_TABS: ShellPrimaryView[] = [
  'converter',
  'history',
  'catalog',
  'dictionary',
  'glossary',
  'visuals',
  'stations',
];

/**
 * True when the click asks the browser for a new tab or window, so the
 * link's own `href` must do the work.
 */
function opensInNewContext(event: MouseEvent): boolean {
  return event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
}

/**
 * Render Convert, History, Rule catalogs, Code names, Glossary, Live map,
 * and Station health. Preferences is not a tab. Beta tabs sit rightmost.
 *
 * @param props.activeView - Currently selected shell view
 * @param props.onNavigate - View change handler
 * @example
 * const _ = true;
 */
export function AppShellNav({ activeView, onNavigate }: AppShellNavProps) {
  const { layout } = useLiveConvertLayout();
  const frame = shellFrameClass(layout.span);
  return (
    <nav
      className="border-b border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-950"
      aria-label="Primary"
      data-testid="app-shell-nav"
    >
      <div className={`mx-auto flex w-full flex-wrap gap-1 px-4 py-2 ${frame}`}>
        {SHELL_NAV_TABS.map((view) => {
          const selected = activeView === view;
          const showBeta = SHELL_NAV_BETA_VIEWS.has(view);
          return (
            <a
              key={view}
              href={pathForView(view) as string}
              role="tab"
              aria-selected={selected}
              data-testid={`shell-nav-${view}`}
              className={
                selected
                  ? 'inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3 py-1.5 text-sm font-medium text-white dark:bg-gray-100 dark:text-gray-900'
                  : 'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100 dark:text-gray-200 dark:hover:bg-gray-800'
              }
              onClick={(event) => {
                if (opensInNewContext(event)) {
                  return;
                }
                event.preventDefault();
                onNavigate(view);
              }}
            >
              {SHELL_NAV_LABELS[view]}
              {showBeta ? (
                <span data-testid={`shell-nav-${view}-beta`}>
                  <BetaBadge className="inline-flex shrink-0" />
                </span>
              ) : null}
            </a>
          );
        })}
      </div>
    </nav>
  );
}
