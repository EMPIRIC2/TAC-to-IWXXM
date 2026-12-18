import { describe, expect, it } from 'vitest';

import {
  APP_ORIGIN,
  APP_ROUTES,
  NOT_FOUND_ROUTE,
  canonicalUrl,
  normalizePath,
  pathForView,
  routeForView,
  viewForPath,
} from './appRoutes';

/** Paths agreed with the operator (EV-page-urls-seo). A change here is a URL break. */
const EXPECTED_PATHS: Record<string, string> = {
  converter: '/',
  results: '/results',
  history: '/history',
  catalog: '/rule-catalogs',
  dictionary: '/code-names',
  glossary: '/glossary',
  visuals: '/live-map',
  stations: '/station-health',
  feed: '/live-feed',
  dissemination: '/dissemination',
  preferences: '/preferences',
  help: '/help',
  profile: '/profile',
  privacy: '/privacy',
  wis2: '/wis2-setup',
  login: '/login',
  register: '/register',
  reset: '/reset-password',
};

describe('appRoutes table', () => {
  it('keeps the agreed URL for every page', () => {
    expect(Object.fromEntries(APP_ROUTES.map((r) => [r.view, r.path]))).toEqual(
      EXPECTED_PATHS,
    );
  });

  it('gives every page a unique path, title, and description', () => {
    for (const key of ['path', 'title', 'description'] as const) {
      const values = APP_ROUTES.map((route) => route[key]);
      expect(new Set(values).size, key).toBe(values.length);
    }
  });

  it('uses lower-case paths with no trailing slash, query, or fragment', () => {
    for (const route of APP_ROUTES) {
      expect(route.path, route.view).toMatch(/^\/$|^\/[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });

  it('indexes only the public reference pages', () => {
    expect(APP_ROUTES.filter((r) => r.index).map((r) => r.view)).toEqual([
      'converter',
      'catalog',
      'dictionary',
      'glossary',
      'visuals',
      'stations',
    ]);
    expect(NOT_FOUND_ROUTE.index).toBe(false);
  });

  it('builds canonical URLs on the production origin', () => {
    expect(APP_ORIGIN).toBe('https://app.tac-to-iwxxm.com');
    expect(canonicalUrl(routeForView('converter')!)).toBe(
      'https://app.tac-to-iwxxm.com/',
    );
    expect(canonicalUrl(routeForView('visuals')!)).toBe(
      'https://app.tac-to-iwxxm.com/live-map',
    );
  });
});

describe('normalizePath', () => {
  it.each([
    ['/', '/'],
    ['', '/'],
    ['//', '/'],
    ['/index.html', '/'],
    ['/history', '/history'],
    ['/history/', '/history'],
    ['/history///', '/history'],
    ['/history/index.html', '/history'],
  ])('%s -> %s', (input, expected) => {
    expect(normalizePath(input)).toBe(expected);
  });
});

describe('viewForPath', () => {
  it('finds the view for every page path, with or without a trailing slash', () => {
    for (const route of APP_ROUTES) {
      expect(viewForPath(route.path), route.path).toBe(route.view);
      expect(viewForPath(`${route.path}/`), `${route.path}/`).toBe(route.view);
    }
  });

  it.each([
    '/quality/foo-stem',
    '/History',
    '/LIVE-MAP',
    '/live-map/extra',
    '/visuals',
    '/catalog',
    '/stations',
    '/profiles',
    '/404.html',
    '/history.html',
    '/..',
    '/%2e%2e/history',
    '/live-map%20',
  ])('gives notFound for %s', (path) => {
    expect(viewForPath(path)).toBe('notFound');
  });

  it('keeps the auth callback paths', () => {
    expect(viewForPath('/auth/callback')).toBe('callback');
    expect(viewForPath('/auth/confirm')).toBe('callback');
  });

  it('keeps opening Convert for other legacy /auth/ paths', () => {
    expect(viewForPath('/auth/reset')).toBe('converter');
    expect(viewForPath('/auth')).toBe('notFound');
  });
});

describe('pathForView / routeForView', () => {
  it('returns the path for a page view', () => {
    expect(pathForView('stations')).toBe('/station-health');
    expect(pathForView('converter')).toBe('/');
  });

  it('returns null for views that keep the current URL', () => {
    expect(pathForView('verify')).toBeNull();
    expect(pathForView('callback')).toBeNull();
    expect(pathForView('notFound')).toBeNull();
  });

  it('returns route records, including not-found metadata', () => {
    expect(routeForView('glossary')?.heading).toBe('Glossary');
    expect(routeForView('notFound')).toBe(NOT_FOUND_ROUTE);
    expect(routeForView('verify')).toBeUndefined();
  });
});
