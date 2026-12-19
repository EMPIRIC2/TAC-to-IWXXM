import { APIRequestContext, expect, Page } from '@playwright/test';
import { fillManualTac } from './playwright-tac-editor';

export { applyTacSpanFix, fillManualTac } from './playwright-tac-editor';
export {
  E2E_SUPABASE_ANON_KEY,
  E2E_SUPABASE_URL,
  loginAccessTokenViaSupabase,
} from './playwright-supabase-auth';

/**
 * E2E helpers for the public app (F21 Amended F22 F31).
 *
 * Guest convert remains public ({@link openPublicConverter}). Optional Auth login
 * fixtures are restored for UJ-046 / TC-F31-003..004 (E2E_USER_* or ADMIN_*).
 */

/** Optional Auth fixture email (UJ-046). */
export const E2E_USER_EMAIL =
  process.env.E2E_USER_EMAIL ??
  process.env.PLAYWRIGHT_ADMIN_EMAIL ??
  process.env.ADMIN_EMAIL ??
  '';

/** Optional Auth fixture password (UJ-046). */
export const E2E_USER_PASSWORD =
  process.env.E2E_USER_PASSWORD ??
  process.env.PLAYWRIGHT_ADMIN_PASSWORD ??
  process.env.ADMIN_PASSWORD ??
  '';

/** True when targeting provisional DOKS (Host-header / resolver-rules). */
export function isDoksProvisionalPlaywright(): boolean {
  return (
    process.env.PLAYWRIGHT_DOKS_PROVISIONAL === '1' ||
    /doks\.placeholder\.metar-iwxxm\.local/i.test(
      process.env.PLAYWRIGHT_BASE_URL ?? process.env.LIVE_FRONTEND_URL ?? '',
    )
  );
}

/**
 * Extra headers for API request fixture against provisional DOKS LB IP.
 *
 * Chromium resolves placeholder FE/API hosts via `--host-resolver-rules`; Node's
 * request context does not — callers hit `LIVE_API_URL` (LB IP) with Host.
 */
export function playwrightApiExtraHeaders(): Record<string, string> {
  if (!isDoksProvisionalPlaywright()) {
    return {};
  }
  const host = process.env.DOKS_API_HOST ?? 'api.doks.placeholder.metar-iwxxm.local';
  return { Host: host };
}

/** API base for Playwright request fixtures (local default 18001). */
export function playwrightApiBaseUrl(): string {
  return (
    process.env.PLAYWRIGHT_API_BASE_URL?.replace(/\/$/, '') ??
    process.env.LIVE_API_URL?.replace(/\/$/, '') ??
    process.env.VITE_API_BASE_URL?.replace(/\/$/, '') ??
    'http://localhost:18001'
  );
}

/** POST/GET helper that applies provisional DOKS Host header when needed. */
export async function playwrightApiFetch(
  request: APIRequestContext,
  path: string,
  options: Parameters<APIRequestContext['fetch']>[1] = {},
): Promise<Awaited<ReturnType<APIRequestContext['fetch']>>> {
  const base = playwrightApiBaseUrl();
  const url = path.startsWith('http')
    ? path
    : `${base}${path.startsWith('/') ? '' : '/'}${path}`;
  const headers = {
    ...playwrightApiExtraHeaders(),
    ...(options.headers ?? {}),
  };
  return request.fetch(url, { ...options, headers });
}

/**
 * Answer the first-visit consent banner with "No thanks" when it shows, then
 * close the confirmation line. (The F22 privacy notice it replaced is gone.)
 * [Corpus: fr FR-100]
 */
export async function dismissPrivacyNoticeIfPresent(page: Page): Promise<void> {
  const banner = page.getByTestId('consent-banner');
  if ((await banner.count()) === 0) {
    return;
  }
  await banner.getByRole('button', { name: 'No thanks', exact: true }).click();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  // Opposite state: the banner was on the page before the answer.
  await expect(banner).toHaveCount(0);
}

/** Open the public converter shell (F21 — no login / JWT). */
export async function openPublicConverter(page: Page): Promise<void> {
  // The Convert page (UI redesign phase 2) has its own heading.
  const heading = page.getByTestId('convert-shell');
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  try {
    await expect(heading).toBeVisible({ timeout: 10000 });
  } catch {
    // Live staging can intermittently serve a stale or incomplete first load.
    // Retry one clean navigation before failing the spec.
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(heading).toBeVisible({ timeout: 20000 });
    await dismissPrivacyNoticeIfPresent(page);
    return;
  }
  await dismissPrivacyNoticeIfPresent(page);
}

/**
 * Leave the Calmer Convert empty hero so convert-shell / Settings / Expand
 * parameters are available. Types a seed METAR (no example chip — #1436).
 *
 * Prefer {@link openPublicConverter} alone when a test asserts empty-hero UX.
 */
export async function leaveCalmEmptyHero(page: Page): Promise<void> {
  const hero = page.getByTestId('convert-empty-hero');
  if ((await hero.count()) === 0) {
    return;
  }
  await fillManualTac(page, 'METAR KJFK 010000Z 00000KT 10SM SKC 10/00 A2992=');
  await expect(hero).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByTestId('convert-button')).toBeVisible();
}

/** Click the Convert control (strip or empty-hero CTA; both use convert-button). */
export async function clickConvertButton(page: Page): Promise<void> {
  await page.getByTestId('convert-button').click();
}

/** Open the optional login view from the public converter (F31). */
export async function gotoLogin(page: Page): Promise<void> {
  await openPublicConverter(page);
  await page.getByTestId('sign-in-button').click();
  await expect(page.getByTestId('login-view')).toBeVisible({ timeout: 10_000 });
}

/**
 * Open the sign-in form, where the email field and account button exist, then
 * return to the public converter.
 */
export async function openSignInFormThenReturn(page: Page): Promise<void> {
  await page.getByTestId('sign-in-button').click();
  await expect(page.getByTestId('login-view')).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('#email')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Sign in to account', exact: true }),
  ).toBeVisible();
  // Sign in has no guest button in the redesign: the menu goes back to Convert.
  await page.getByTestId('shell-nav-converter').click();
  // targets the TAC to IWXXM heading
  await expect(page.getByTestId('convert-shell')).toBeVisible({
    timeout: 10_000,
  });
}

/** Open the optional register view from the public converter (F31 / UJ-003). */
export async function gotoRegister(page: Page): Promise<void> {
  await gotoLogin(page);
  // Sign in links to Create account (phase 3 restyle). [Corpus: fr FR-098]
  await page.getByTestId('login-create').click();
  await expect(page.getByTestId('register-view')).toBeVisible({ timeout: 10_000 });
}

/**
 * Sign in with E2E_USER_* / ADMIN_* and return to the converter (UJ-046).
 *
 * Requires credentials in the environment; used for TC-F31-003/004 live paths.
 */
export async function loginAsE2EUser(page: Page): Promise<void> {
  if (!E2E_USER_EMAIL || !E2E_USER_PASSWORD) {
    throw new Error(
      'loginAsE2EUser requires E2E_USER_EMAIL/E2E_USER_PASSWORD (or ADMIN_*).',
    );
  }
  await openPublicConverter(page);
  await gotoLogin(page);
  await page.locator('#email').fill(E2E_USER_EMAIL);
  await page.locator('#password').fill(E2E_USER_PASSWORD);
  await page.getByRole('button', { name: 'Sign in to account', exact: true }).click();
  await expect(page.getByTestId('convert-shell')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('logout-button')).toBeVisible({ timeout: 20_000 });
}

/** Open the public converter (F21 — no login / mock JWT). */
export async function openConverterWithMockSession(page: Page): Promise<void> {
  await openPublicConverter(page);
}

/**
 * Local T2 path: F21 public app — open converter without login/JWT.
 *
 * Leaves the calm empty hero intact. Call {@link leaveCalmEmptyHero},
 * {@link fillManualTac}, or {@link openConvertSettings} when shell chrome is required.
 */
export async function openConverterForE2e(page: Page): Promise<void> {
  await openPublicConverter(page);
}

/** Operator input-mode button suffixes (`data-testid="input-mode-…"`). */
export type E2eInputMode = 'tac' | 'ahl_bulletin' | 'collect_iwxxm' | 'validate_iwxxm';

const EMPTY_HERO_OTHER_TASK: Record<Exclude<E2eInputMode, 'tac'>, string> = {
  ahl_bulletin: 'Convert a full bulletin (AHL)',
  validate_iwxxm: 'Validate existing IWXXM',
  collect_iwxxm: 'Build a COLLECT bundle',
};

/** Open the Report options drawer on Convert (UI redesign phase 2). */
export async function openConvertSettings(page: Page): Promise<void> {
  if ((await page.getByTestId('convert-options').count()) === 0) {
    await page.getByTestId('convert-settings-cog').click();
  }
  await expect(
    page.getByRole('dialog', { name: 'Report options', exact: true }),
  ).toBeVisible();
}

/**
 * Open one section of the Convert result panel (UI redesign phase 2).
 *
 * @param page - Playwright page hosting Convert.
 * @param section - Section test id suffix: notes, decoded, xml, validation or files.
 * @param timeoutMs - Max wait for the result after convert.
 */
export async function openConvertSection(
  page: Page,
  section: 'notes' | 'decoded' | 'xml' | 'validation' | 'files',
  timeoutMs = 45_000,
): Promise<void> {
  await ensureConvertResultsDrawerOpen(page, timeoutMs);
  const toggle = page.getByTestId(`convert-acc-${section}`);
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') {
    await toggle.click();
  }
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}

/**
 * Open Preferences through the side menu: Profile, then Preferences.
 * [Corpus: ui-style §Side menu]
 */
export async function openPreferencesFromShell(page: Page): Promise<void> {
  await page.getByTestId('shell-tool-profile').click();
  await page.getByTestId('workbench-open-preferences').click();
}

/**
 * Open the Help page from the side menu. The help checklist dialog it used
 * to open is gone: Help is a page of sections (phase 3).
 * [Corpus: ui-style §Help]
 */
export async function openHelpPage(page: Page): Promise<void> {
  await page.getByTestId('shell-tool-help').click();
  await expect(page.getByTestId('help-page')).toBeVisible();
}

/**
 * Open a Beta page from the side menu. Beta pages are hidden until
 * "Show Beta features" is on, so the preference is turned on first when the
 * item is absent. [Corpus: fr FR-083]
 */
export async function openBetaNavItem(
  page: Page,
  view: 'visuals' | 'feed' | 'stations' | 'dissemination',
): Promise<void> {
  const item = page.getByTestId(`shell-nav-${view}`);
  if ((await item.count()) === 0) {
    await page.evaluate(() => {
      localStorage.setItem(
        'tac-to-iwxxm.display-preferences',
        JSON.stringify({ showBeta: true }),
      );
      window.dispatchEvent(new StorageEvent('storage'));
    });
  }
  await item.click();
}

/**
 * On Preferences: open the Converting section, then its "Conversion steps"
 * disclosure, so the library pickers show. [Corpus: fr FR-099]
 */
async function revealConversionSteps(page: Page): Promise<void> {
  await expect(page.getByTestId('preferences-page')).toBeVisible({ timeout: 20_000 });
  const section = page.getByTestId('prefs-section-c');
  if ((await section.getAttribute('data-open')) !== 'true') {
    await section.locator('button[aria-expanded]').first().click();
  }
  await expect(section).toHaveAttribute('data-open', 'true');
  const details = section.locator('details', {
    has: page.locator('summary', { hasText: 'Conversion steps' }),
  });
  if ((await details.getAttribute('open')) === null) {
    await details.locator('summary').click();
  }
  await expect(details).toHaveAttribute('open', '');
  await expect(page.getByTestId('preferences-conversion-steps')).toBeVisible();
  await expect(page.getByTestId('library-pickers-bar')).toBeVisible();
}

/**
 * Go to /preferences and show the conversion-step library pickers
 * (Converting section, "Conversion steps"). Changes there apply at once.
 * [Corpus: fr FR-099]
 */
export async function openConversionSteps(page: Page): Promise<void> {
  await page.goto('/preferences', { waitUntil: 'domcontentloaded' });
  await dismissPrivacyNoticeIfPresent(page);
  await revealConversionSteps(page);
}

/**
 * Open Preferences from the side menu (keeps the Convert state of the
 * single-page app) and show the conversion-step library pickers.
 */
export async function openConvertLibraryPickers(page: Page): Promise<void> {
  await openPreferencesFromShell(page);
  await revealConversionSteps(page);
}

/** Choose TAC / AHL / collect / validate input mode (hero Other tasks or Settings). */
export async function selectInputMode(page: Page, mode: E2eInputMode): Promise<void> {
  // UI redesign phase 2: Convert takes TAC (or an uploaded IWXXM file); the
  // input-mode chooser is gone. Only the TAC mode remains.
  if (mode !== 'tac') {
    throw new Error(
      `Input mode ${EMPTY_HERO_OTHER_TASK[mode]} was removed from Convert`,
    );
  }
  await expect(page.getByTestId('tac-editor')).toBeVisible();
}

/**
 * Replace the manual TAC editor contents with the given METAR/SPECI text.
 *
 * @param page - Playwright page hosting the converter.
 * @param metar - TAC string to insert.
 */
/**
 * Fill the manual TAC editor and click the convert button.
 *
 * @param page - Playwright page hosting the converter.
 * @param metar - TAC string to convert.
 */
export async function convertManualMetar(page: Page, metar: string): Promise<void> {
  await fillManualTac(page, metar);
  await clickConvertButton(page);
}

/**
 * Ensure the Results drawer is open after convert.
 *
 * @param page - Playwright page hosting the converter.
 * @param timeoutMs - Max wait for the drawer after convert.
 */
export async function ensureConvertResultsDrawerOpen(
  page: Page,
  timeoutMs = 45_000,
): Promise<void> {
  // UI redesign phase 2: one result panel (or the failed panel) under the input.
  await expect(
    page.getByTestId('convert-result').or(page.getByTestId('convert-failed')),
  ).toBeVisible({
    timeout: timeoutMs,
  });
}

/**
 * Open the IWXXM section of the Convert result and wait for the XML.
 *
 * @param page - Playwright page hosting the converter.
 * @param timeoutMs - Max wait for the result after convert.
 */
export async function openConvertIwxxmTab(
  page: Page,
  timeoutMs = 45_000,
): Promise<void> {
  await openConvertSection(page, 'xml', timeoutMs);
  await expect(page.getByTestId('iwxxm-preview-xml')).toBeVisible({ timeout: 15_000 });
}

/**
 * Open the Files section of the Convert result (download, remove, ZIP).
 *
 * @param page - Playwright page hosting the converter.
 * @param timeoutMs - Max wait for the result after convert.
 */
export async function openConvertDownloadsTab(
  page: Page,
  timeoutMs = 45_000,
): Promise<void> {
  await openConvertSection(page, 'files', timeoutMs);
  await expect(page.getByTestId('convert-files')).toBeVisible({ timeout: 15_000 });
}

/**
 * Open the Decoded section of the Convert result.
 *
 * @param page - Playwright page hosting the converter.
 */
export async function openConvertDecoderTab(page: Page): Promise<void> {
  await openConvertSection(page, 'decoded');
  await expect(page.getByTestId('decode-segments')).toBeVisible();
}

/**
 * Open the Notes section of the Convert result (lint and convert findings).
 *
 * @param page - Playwright page hosting the converter.
 */
export async function openConvertConsoleTab(page: Page): Promise<void> {
  await openConvertSection(page, 'notes');
}

/**
 * Clear the report with New TAC.
 *
 * @param page - Playwright page hosting the converter.
 */
export async function clearConvertWorkbench(page: Page): Promise<void> {
  await page.getByTestId('convert-new-tac').click();
  await expect(page.getByTestId('tac-editor')).toHaveValue('');
}

/**
 * Seed a work session into the F21 IndexedDB store (`tac-work-sessions`).
 *
 * Must run after the origin is loaded (same origin as the app).
 */
export async function seedLocalWorkSession(
  page: Page,
  session: Record<string, unknown>,
): Promise<void> {
  await page.evaluate(async (row) => {
    const DB_NAME = 'tac-work-sessions';
    const STORE = 'sessions';
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: 'id' });
          store.createIndex('by-updated', 'updated_at');
          store.createIndex('by-product', 'product');
          store.createIndex('by-status', 'status');
        }
      };
      req.onerror = () => reject(req.error ?? new Error('idb open failed'));
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(row);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error ?? new Error('idb put failed'));
      };
    });
  }, session);
}
