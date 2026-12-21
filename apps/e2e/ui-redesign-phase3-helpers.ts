/**
 * Helpers for the UI redesign phase 3 specs: settings and reference pages,
 * consent, privacy, and a routed Supabase Auth for signed-in Profile tests.
 *
 * [Corpus: fr FR-098 FR-099 FR-100] [Corpus: api §Privacy] [Corpus: tests]
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import {
  expect as baseExpect,
  type APIRequestContext,
  type APIResponse,
  type Locator,
  type Page,
  type Request,
  type Route,
} from '@playwright/test';

import { playwrightApiBaseUrl } from './playwright-e2e-helpers';
import { buildSiteTermsStorageState } from './playwright-site-terms-storage';

/**
 * `expect` with a longer wait: the shared review machine is often under
 * heavy load, so the 5 s default gives false failures.
 */
export const expect = baseExpect.configure({ timeout: 15_000 });

/** Per-spec timeouts for the same reason. */
export const SLOW_MACHINE = {
  actionTimeout: 30_000,
  navigationTimeout: 60_000,
} as const;

/** Reference widths of the redesign. */
export const REFERENCE_WIDTHS = [390, 820, 1280, 1440, 1920] as const;

/** Browser storage keys the pages use. */
export const KEYS = {
  consent: 'tac-to-iwxxm.consent',
  clientId: 'tac-to-iwxxm.client-id',
  display: 'tac-to-iwxxm.display-preferences',
  app: 'tac-to-iwxxm.app-preferences',
  converter: 'metar_converter_preferences',
  siteTerms: 'tac_privacy_preferences',
  liveWorkbench: 'tac_live_workbench_preferences',
  /** localStorage: "Keep me signed in" was off. */
  signInSessionOnly: 'tac-to-iwxxm.sign-in-session-only',
  /** sessionStorage: this browser session made the sign-in. */
  signInSessionMark: 'tac-to-iwxxm.sign-in-session',
} as const;

/** Supabase project URL from apps/frontend/public/config.json. */
export const SUPABASE_URL = 'https://ktvxijislbtgqapllmuk.supabase.co';
/** supabase-js session key for that project. */
export const SUPABASE_SESSION_KEY = 'sb-ktvxijislbtgqapllmuk-auth-token';

/**
 * Storage state with accepted site terms but no consent choice, so the
 * consent banner asks. [Corpus: fr FR-100]
 */
export function storageWithoutConsent(
  baseUrl: string,
): ReturnType<typeof buildSiteTermsStorageState> {
  const state = buildSiteTermsStorageState(baseUrl);
  return {
    cookies: [],
    origins: state.origins.map((origin) => ({
      origin: origin.origin,
      localStorage: origin.localStorage.filter((item) => item.name !== KEYS.consent),
    })),
  };
}

/** Base URL the specs run against. */
export function baseUrl(): string {
  return process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:18000';
}

/** Store the theme and display preferences once, before the app loads. */
export async function seedDisplay(
  page: Page,
  theme: string,
  preferences: Record<string, unknown> = {},
): Promise<void> {
  await page.addInitScript(
    ([themeValue, stored]) => {
      // Seed once: a reload must keep what the operator saved.
      if (localStorage.getItem('theme') === null) {
        localStorage.setItem('theme', themeValue);
        localStorage.setItem('tac-to-iwxxm.display-preferences', stored);
      }
    },
    [theme, JSON.stringify(preferences)] as const,
  );
}

/** Open a page by path and wait for its marker. */
export async function openPage(
  page: Page,
  path: string,
  marker: string,
): Promise<void> {
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId(marker)).toBeVisible({ timeout: 20_000 });
}

/** The head button of an accordion section; buttons in its body are not matched. */
export function sectionHead(section: Locator): Locator {
  return section.locator(':scope > h2 > button[aria-expanded]');
}

/** Open an accordion section (head button inside the section) when closed. */
export async function openSection(page: Page, testId: string): Promise<void> {
  const section = page.getByTestId(testId);
  if ((await section.getAttribute('data-open')) !== 'true') {
    await sectionHead(section).click();
  }
  await expect(section).toHaveAttribute('data-open', 'true');
}

/**
 * Fill form fields by CSS selector and wait until every value is in place.
 *
 * After a refused submit, react-hook-form focuses the first invalid field
 * again on a timer. Under load that can land in the middle of a fill, and the
 * text goes to the other field, so all fields are filled again until they hold.
 */
export async function fillFields(
  page: Page,
  values: Record<string, string>,
): Promise<void> {
  await expect(async () => {
    for (const [selector, value] of Object.entries(values)) {
      await page.locator(selector).fill(value);
    }
    for (const [selector, value] of Object.entries(values)) {
      await expect(page.locator(selector)).toHaveValue(value, { timeout: 500 });
    }
  }).toPass({ timeout: 15_000 });
}

/** Save the Preferences draft and wait until nothing is unsaved. */
export async function savePreferences(page: Page): Promise<void> {
  await page.getByTestId('prefs-save').click();
  await expect(page.getByTestId('prefs-dirty')).toHaveText('No unsaved changes');
}

/** Parsed JSON from browser storage, or null. */
export async function storedJson(page: Page, key: string): Promise<unknown> {
  return page.evaluate((name) => {
    const raw = localStorage.getItem(name);
    return raw ? (JSON.parse(raw) as unknown) : null;
  }, key);
}

/** The browser's random analytics client id. */
export async function browserClientId(page: Page): Promise<string> {
  const id = await page.evaluate((key) => localStorage.getItem(key), KEYS.clientId);
  // The privacy API takes only v4 UUIDs. [Corpus: api §Privacy]
  expect(id, 'client id stored after a consent choice').toMatch(
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
  );
  return id as string;
}

/** Page scrolls sideways when this is false. */
export async function expectNoHorizontalScroll(
  page: Page,
  label: string,
): Promise<void> {
  const sizes = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    inner: window.innerWidth,
  }));
  expect(
    sizes.scroll,
    `${label}: scrollWidth ${sizes.scroll} <= innerWidth ${sizes.inner}`,
  ).toBeLessThanOrEqual(sizes.inner);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Call the privacy API from the test, waiting out the per-minute rate limit
 * (429) of the shared local API.
 */
export async function privacyApi(
  request: APIRequestContext,
  method: 'GET' | 'POST' | 'DELETE',
  path: string,
  data?: unknown,
): Promise<APIResponse> {
  const url = `${playwrightApiBaseUrl()}/api/v1/privacy${path}`;
  for (let attempt = 0; ; attempt += 1) {
    const response = await request.fetch(url, {
      method,
      data,
      headers: data === undefined ? {} : { 'Content-Type': 'application/json' },
    });
    if (response.status() !== 429 || attempt >= 4) {
      return response;
    }
    await sleep(15_000);
  }
}

/** Shape of POST /privacy/export. */
export interface PrivacyExportBody {
  client_id: string;
  consent_history: Record<string, unknown>[];
  usage_events: Record<string, unknown>[];
  error_reports: Record<string, unknown>[];
}

/** Export what the server holds for a client id. */
export async function exportFor(
  request: APIRequestContext,
  clientId: string,
): Promise<PrivacyExportBody> {
  const response = await privacyApi(request, 'POST', '/export', {
    client_id: clientId,
  });
  expect(response.status()).toBe(200);
  return (await response.json()) as PrivacyExportBody;
}

/** One valid usage event for a direct POST. */
export function usageEvent(): Record<string, unknown> {
  return { name: 'page_view', page: '/', occurred_at: new Date().toISOString() };
}

/**
 * Let the browser's privacy API calls reach the real API, but retry one
 * that the shared local API answered with 429 (rate limit) so the page sees
 * the real answer. Returns the requests seen.
 */
export async function passPrivacyCallsWithRetry(page: Page): Promise<Request[]> {
  const seen: Request[] = [];
  await page.route('**/api/v1/privacy/**', async (route: Route) => {
    seen.push(route.request());
    for (let attempt = 0; ; attempt += 1) {
      const response = await route.fetch();
      if (response.status() !== 429 || attempt >= 4) {
        await route.fulfill({ response });
        return;
      }
      await sleep(15_000);
    }
  });
  return seen;
}

/**
 * Answer every privacy API call with a canned success (screenshots and
 * keyboard checks; keeps the shared API's rate limit for the real tests).
 */
export async function fakePrivacyApi(page: Page): Promise<void> {
  const headers = { 'Access-Control-Allow-Origin': '*' };
  await page.route('**/api/v1/privacy/**', async (route) => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    const json = (status: number, body: unknown) =>
      route.fulfill({
        status,
        headers,
        contentType: 'application/json',
        body: JSON.stringify(body),
      });
    if (method === 'OPTIONS') {
      await route.fulfill({
        status: 204,
        headers: {
          ...headers,
          'Access-Control-Allow-Headers': '*',
          'Access-Control-Allow-Methods': '*',
        },
      });
      return;
    }
    if (url.pathname.endsWith('/consent')) {
      await json(201, { recorded_at: new Date().toISOString() });
    } else if (url.pathname.endsWith('/export')) {
      const body = (route.request().postDataJSON() ?? {}) as { client_id?: string };
      await json(200, {
        client_id: body.client_id ?? null,
        exported_at: new Date().toISOString(),
        consent_history: [],
        usage_events: [],
        error_reports: [],
        truncated: false,
      });
    } else if (url.pathname.endsWith('/delete')) {
      await json(200, { deleted_usage_events: 3, deleted_error_reports: 0 });
    } else {
      await json(202, { accepted: 1 });
    }
  });
}

/** Unsigned JWT-shaped token (never sent to a real service). */
export function fakeJwt(email: string): string {
  const encode = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({
    sub: '00000000-0000-4000-8000-00000000e2e0',
    email,
    exp,
    role: 'authenticated',
    aud: 'authenticated',
  })}.e2e-signature`;
}

/** Fake Auth user returned by the routed Supabase. */
export const FAKE_USER = {
  id: '00000000-0000-4000-8000-00000000e2e0',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'operator@met-office.example',
  last_sign_in_at: '2026-12-18T09:00:00.000Z',
  created_at: '2026-01-01T00:00:00.000Z',
  app_metadata: { provider: 'email' },
  user_metadata: { name: 'Ana Operator', organisation: 'Test Met Service' },
};

/** Requests made to the routed Supabase. */
export interface SupabaseLog {
  requests: { method: string; url: string; body: unknown }[];
}

/**
 * Sign in without a real Auth service: seed the app tokens and the
 * supabase-js session, and answer Supabase REST calls with fakes.
 * Every other Supabase call is aborted so no real request leaves.
 */
export async function signInWithRoutedSupabase(page: Page): Promise<SupabaseLog> {
  const log: SupabaseLog = { requests: [] };
  const token = fakeJwt(FAKE_USER.email);
  await page.addInitScript(
    ([accessToken, sessionKey, user]) => {
      // Seed once, so a sign-out is not undone by a reload.
      if (sessionStorage.getItem('e2e-signed-in-seeded') === '1') {
        return;
      }
      sessionStorage.setItem('e2e-signed-in-seeded', '1');
      const expiresAt = Math.floor(Date.now() / 1000) + 3600;
      localStorage.setItem('access_token', accessToken);
      localStorage.setItem('refresh_token', 'e2e-refresh-token');
      localStorage.setItem('expires_at', String(expiresAt));
      localStorage.setItem(
        sessionKey,
        JSON.stringify({
          access_token: accessToken,
          refresh_token: 'e2e-refresh-token',
          token_type: 'bearer',
          expires_in: 3600,
          expires_at: expiresAt,
          user: JSON.parse(user),
        }),
      );
    },
    [token, SUPABASE_SESSION_KEY, JSON.stringify(FAKE_USER)] as const,
  );
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
  };
  await page.route(`${SUPABASE_URL}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: cors });
      return;
    }
    let body: unknown = null;
    try {
      body = request.postDataJSON();
    } catch {
      body = request.postData();
    }
    log.requests.push({ method: request.method(), url: request.url(), body });
    const json = (status: number, value: unknown) =>
      route.fulfill({
        status,
        headers: cors,
        contentType: 'application/json',
        body: JSON.stringify(value),
      });
    if (url.pathname === '/auth/v1/user' && request.method() === 'GET') {
      await json(200, FAKE_USER);
    } else if (url.pathname === '/auth/v1/user' && request.method() === 'PUT') {
      const data = (body as { data?: Record<string, unknown> } | null)?.data ?? {};
      await json(200, {
        ...FAKE_USER,
        user_metadata: { ...FAKE_USER.user_metadata, ...data },
      });
    } else if (url.pathname === '/auth/v1/logout') {
      await route.fulfill({ status: 204, headers: cors });
    } else {
      await route.abort();
    }
  });
  return log;
}

/** Answer Supabase sign-up and recover calls without a real service. */
export async function fakeSupabaseAnonymous(page: Page): Promise<SupabaseLog> {
  const log: SupabaseLog = { requests: [] };
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
  };
  await page.route(`${SUPABASE_URL}/**`, async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: cors });
      return;
    }
    const url = new URL(request.url());
    log.requests.push({
      method: request.method(),
      url: request.url(),
      body: request.postData(),
    });
    if (url.pathname === '/auth/v1/recover') {
      await route.fulfill({
        status: 200,
        headers: cors,
        contentType: 'application/json',
        body: '{}',
      });
    } else if (url.pathname === '/auth/v1/token') {
      await route.fulfill({
        status: 400,
        headers: cors,
        contentType: 'application/json',
        body: JSON.stringify({
          error: 'invalid_grant',
          error_description: 'Invalid login credentials',
          msg: 'Invalid login credentials',
        }),
      });
    } else {
      await route.abort();
    }
  });
  return log;
}

/** Full-page screenshot into UI_REDESIGN_SHOTS_DIR. */
export async function shoot(page: Page, dir: string, file: string): Promise<void> {
  mkdirSync(dir, { recursive: true });
  await page.screenshot({
    path: join(dir, file),
    fullPage: true,
    animations: 'disabled',
  });
}
