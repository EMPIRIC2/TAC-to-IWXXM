/**
 * Shared helpers for the Beta Dissemination page specs
 * (`beta-dissemination*.e2e.spec.ts`). [Corpus: tests TC-BETA-DISSEM-001..012]
 */
import { randomUUID } from 'node:crypto';

import { expect, type APIRequestContext, type Page } from '@playwright/test';

import { BETA_API, seedBetaDisplay, signInBeta } from './playwright-beta-auth';

export const METAR = 'METAR TTPP 111800Z 09012KT 9999 FEW022 31/24 Q1013 NOSIG=';
const TAF = 'TAF TTPP 111700Z 1118/1218 09010KT 9999 FEW025 TX32/1118Z TN24/1210Z=';
export const METAR_ID_PART = ':0';

/**
 * Call the local API as one operator. The local API restarts when its
 * source changes, so a call gets a longer wait and one retry.
 */
export async function betaApi(
  request: APIRequestContext,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  apiPath: string,
  options: { token?: string; data?: unknown } = {},
) {
  const call = () =>
    request.fetch(`${BETA_API}/api/v1${apiPath}`, {
      method,
      headers: options.token ? { Authorization: `Bearer ${options.token}` } : {},
      data: options.data,
      timeout: 30_000,
    });
  try {
    return await call();
  } catch {
    return call();
  }
}

/** Origin of the app under test (its own module files are not sends). */
const APP_ORIGIN = new URL(process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:18140')
  .origin;

/**
 * Watch every request that leaves the page for an API or another host;
 * collect the ones whose path names a send or a publish. The dev server's
 * own source modules (such as `DissemStepSend.tsx`) are not counted.
 */
export function watchSends(page: Page): string[] {
  const hits: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    const path = url.pathname.toLowerCase();
    const ownModule = url.origin === APP_ORIGIN && !path.startsWith('/api/');
    if (!ownModule && (path.includes('send') || path.includes('publish'))) {
      hits.push(`${request.method()} ${request.url()}`);
    }
  });
  return hits;
}

/** Save one finished work session with the METAR and the TAF converted. */
async function seedReports(request: APIRequestContext, token: string): Promise<string> {
  const response = await betaApi(request, 'POST', '/work-sessions', {
    token,
    data: {
      product: 'METAR',
      title: 'Dissemination e2e',
      manual_tac: `${METAR}\n${TAF}`,
      status: 'finished',
      converted_results: [
        { tac_input: METAR, iwxxm_xml: '<iwxxm:METAR/>', ok: true },
        { tac_input: TAF, iwxxm_xml: '<iwxxm:TAF/>', ok: true },
      ],
    },
  });
  expect(response.status(), await response.text()).toBe(201);
  const body = (await response.json()) as { id: string };
  return body.id;
}

/** Open the page signed in, with reports in History. */
export async function openSignedIn(
  page: Page,
  request: APIRequestContext,
  search = '',
): Promise<{ token: string; sessionId: string; sub: string }> {
  const sub = randomUUID();
  await seedBetaDisplay(page);
  const token = await signInBeta(page, sub);
  const sessionId = await seedReports(request, token);
  await page.goto(`/dissemination${search}`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('dissem-page')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('dissem-steps')).toBeVisible();
  return { token, sessionId, sub };
}

/** Choose the METAR only and go to step 2. */
export async function toStep2(page: Page, sessionId: string): Promise<void> {
  const metar = page.getByTestId(`dissem-pick-${sessionId}${METAR_ID_PART}-check`);
  await expect(metar).toBeVisible({ timeout: 30_000 });
  await expect(metar).toBeChecked();
  await page.getByTestId('dissem-format-tac').check();
  await page.getByTestId('dissem-next-2').click();
  await expect(page.getByTestId('dissem-step2-toggle')).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await expect(page.getByTestId('dissem-heading-loading')).toHaveCount(0, {
    timeout: 15_000,
  });
}

/** Save station defaults for TTPP in the inline table. */
export async function setTtppDefaults(page: Page): Promise<void> {
  await page.getByTestId('dissem-defaults-toggle').click();
  await page.getByTestId('dissem-def-TTPP-edit').click();
  await page.getByTestId('dissem-def-TTPP-metar').fill('SATD31');
  await page.getByTestId('dissem-def-TTPP-taf').fill('FTTD31');
  await page.getByTestId('dissem-def-TTPP-cccc').fill('TTPP');
  await page.getByTestId('dissem-def-TTPP-save').click();
  await expect(page.getByTestId('dissem-defaults-status')).toHaveText(
    'Station defaults saved.',
  );
  await expect(page.getByTestId('dissem-def-TTPP')).toContainText('SATD31');
}
