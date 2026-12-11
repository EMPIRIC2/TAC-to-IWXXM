/**
 * Shell view state that follows the browser URL.
 * [Corpus: system-spec §Page URLs]
 */

import { useCallback, useEffect, useState } from 'react';

import {
  normalizePath,
  pathForView,
  viewForPath,
  type AppView,
} from '@/utils/appRoutes';
import { applyPageMeta } from '@/utils/pageMeta';

/**
 * Read the view from the URL, follow Back/Forward, and write the URL on
 * navigation. Leaving an auth callback link replaces the history entry so
 * Back does not run the one-time link again.
 *
 * @returns Current view and a navigate function (optional `?query` string)
 * @example
 * const _ = true;
 */
export function useAppRoute(): [AppView, (view: AppView, search?: string) => void] {
  const [view, setView] = useState<AppView>(() =>
    viewForPath(window.location.pathname),
  );

  useEffect(() => {
    const onPopState = () => setView(viewForPath(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    applyPageMeta(view);
  }, [view]);

  const navigate = useCallback((next: AppView, search = '') => {
    const path = pathForView(next);
    const { pathname } = window.location;
    if (path !== null && (path !== normalizePath(pathname) || search !== '')) {
      const method =
        viewForPath(pathname) === 'callback' ? 'replaceState' : 'pushState';
      window.history[method]({}, '', `${path}${search}`);
    }
    setView(next);
  }, []);

  return [view, navigate];
}
