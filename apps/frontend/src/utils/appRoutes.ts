/**
 * Page route table: one URL per shell page.
 *
 * `src/data/appRoutes.json` is the single source for the app, the build-time
 * page HTML (`seoPageHtml.ts`), `public/sitemap.xml` checks, and the live
 * smoke test (`tests/live/test_page_urls_live.py`).
 * Relative imports only: `vite.config.ts` loads this module without aliases.
 * [Corpus: system-spec §Page URLs] [Corpus: product §F7 §F21]
 */

import routesData from '../data/appRoutes.json';

/**
 * Pages that render inside the app shell with the side menu.
 * @example
 * const _ = true;
 */
export type ShellPrimaryView =
  | 'converter'
  | 'results'
  | 'history'
  | 'catalog'
  | 'dictionary'
  | 'glossary'
  | 'visuals'
  | 'feed'
  | 'stations'
  | 'dissemination'
  | 'preferences'
  | 'help'
  | 'profile'
  | 'privacy'
  | 'wis2';

/**
 * Every view the app shell can show.
 * @example
 * const _ = true;
 */
export type AppView =
  | ShellPrimaryView
  | 'login'
  | 'register'
  | 'verify'
  | 'callback'
  | 'reset'
  | 'notFound';

/**
 * One page: its view, URL path, and search metadata.
 * @example
 * const _ = true;
 */
export interface AppRoute {
  /** View the shell renders at this path. */
  view: AppView;
  /** URL path, lower case, no trailing slash (except the root). */
  path: string;
  /** Short page name for the no-script fallback. */
  heading: string;
  /** Document title. */
  title: string;
  /** Meta description. */
  description: string;
  /** False adds `noindex` and keeps the page out of the sitemap. */
  index: boolean;
}

/** Canonical production origin (no trailing slash). */
export const APP_ORIGIN: string = routesData.origin;

/** Pages that have their own URL. */
export const APP_ROUTES = routesData.routes as AppRoute[];

/** Metadata for an unknown path (served with HTTP 404). */
export const NOT_FOUND_ROUTE = routesData.notFound as AppRoute;

/**
 * Remove trailing slashes and the `/index.html` suffix from a path.
 *
 * @param pathname - `window.location.pathname`
 * @returns Path that can be compared with `AppRoute.path`
 * @example
 * const _ = true;
 */
export function normalizePath(pathname: string): string {
  let end = pathname.endsWith('/index.html')
    ? pathname.length - '/index.html'.length
    : pathname.length;
  while (end > 0 && pathname[end - 1] === '/') {
    end -= 1;
  }
  return end === 0 ? '/' : pathname.slice(0, end);
}

/**
 * Find the view for a URL path.
 *
 * Auth callback links keep their existing paths. Other `/auth/` paths
 * (legacy `/auth/reset`) keep opening Convert. An unknown path gives
 * `notFound`.
 *
 * @param pathname - `window.location.pathname`
 * @returns View to render
 * @example
 * const _ = true;
 */
export function viewForPath(pathname: string): AppView {
  if (pathname.includes('/auth/callback') || pathname.includes('/auth/confirm')) {
    return 'callback';
  }
  const path = normalizePath(pathname);
  if (path.startsWith('/auth/')) {
    return 'converter';
  }
  return APP_ROUTES.find((route) => route.path === path)?.view ?? 'notFound';
}

/**
 * Find the route record for a view.
 *
 * @param view - App view
 * @returns Route, or undefined for views without their own URL (verify, callback)
 * @example
 * const _ = true;
 */
export function routeForView(view: AppView): AppRoute | undefined {
  if (view === 'notFound') {
    return NOT_FOUND_ROUTE;
  }
  return APP_ROUTES.find((route) => route.view === view);
}

/**
 * Find the URL path for a view.
 *
 * @param view - App view
 * @returns Path, or null when the view keeps the current URL
 * @example
 * const _ = true;
 */
export function pathForView(view: AppView): string | null {
  if (view === 'notFound') {
    return null;
  }
  return routeForView(view)?.path ?? null;
}

/**
 * Build the canonical URL for a route.
 *
 * @param route - Route record
 * @returns Absolute production URL
 * @example
 * const _ = true;
 */
export function canonicalUrl(route: AppRoute): string {
  return `${APP_ORIGIN}${route.path}`;
}
