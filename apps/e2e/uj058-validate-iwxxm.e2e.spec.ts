/**
 * UJ-058 / TC-EV057-838-005 — Validate existing IWXXM without TAC convert.
 *
 * Local T2 smoke. Live H4–H5 remains stage 13 after staging deploy.
 * Stubs POST /api/v1/validate so CI does not depend on Schematron/XSD bring-up.
 */
import { expect, test, type Page } from '@playwright/test';
import {
  dismissPrivacyNoticeIfPresent,
  openPublicConverter,
  selectInputMode,
} from './playwright-e2e-helpers';

const GOOD_XML = `<?xml version="1.0" encoding="UTF-8"?>
<iwxxm:METAR xmlns:iwxxm="http://icao.int/iwxxm/2025-2"
  xmlns:gml="http://www.opengis.net/gml/3.2"
  gml:id="metar-uj058">
  <iwxxm:observationTime>
    <gml:TimeInstant gml:id="t0">
      <gml:timePosition>2026-08-15T12:00:00Z</gml:timePosition>
    </gml:TimeInstant>
  </iwxxm:observationTime>
</iwxxm:METAR>`;

const BROKEN_XML = '<not-a-valid-iwxxm>broken</not-a-valid-iwxxm>';

async function stubValidate(
  page: Page,
  report: Record<string, unknown>,
): Promise<void> {
  await page.route('**/api/v1/validate**', async (route) => {
    if (route.request().method() !== 'POST') {
      await route.fallback();
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(report),
    });
  });
}

test.describe('UJ-058: Validate existing IWXXM (TC-EV057-838)', () => {
  test('Validate mode paste broken XML shows structured fail; no convert required', async ({
    page,
  }) => {
    await stubValidate(page, {
      is_valid: false,
      package_ok: false,
      profile: 'ICAO_2025',
      layers_run: ['xsd'],
      layers_passed: [],
      layers_failed: ['xsd'],
      issues: [
        { code: 'NOT_IWXXM', message: 'Not a valid IWXXM document', severity: 'error' },
      ],
      package_issues: [],
    });
    await openPublicConverter(page);
    await dismissPrivacyNoticeIfPresent(page);

    await selectInputMode(page, 'validate_iwxxm');
    await expect(page.getByTestId('validate-iwxxm-help')).toBeVisible();

    const editor = page.getByLabel('Enter IWXXM XML manually', { exact: true });
    await editor.click();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
    await page.keyboard.insertText(BROKEN_XML);

    await page.getByRole('button', { name: 'Validate IWXXM XML', exact: true }).click();

    await expect(page.getByTestId('validate-iwxxm-report')).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByTestId('validate-iwxxm-status')).toContainText(/Invalid/i);
  });

  test('Validate mode paste minimal IWXXM returns a report panel', async ({ page }) => {
    await stubValidate(page, {
      is_valid: true,
      package_ok: true,
      profile: 'ICAO_2025',
      layers_run: ['xsd'],
      layers_passed: ['xsd'],
      layers_failed: [],
      issues: [],
      package_issues: [],
    });
    await openPublicConverter(page);
    await dismissPrivacyNoticeIfPresent(page);

    await selectInputMode(page, 'validate_iwxxm');
    const editor = page.getByLabel('Enter IWXXM XML manually', { exact: true });
    await editor.click();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
    await page.keyboard.insertText(GOOD_XML);

    await page.getByRole('button', { name: 'Validate IWXXM XML', exact: true }).click();

    await expect(page.getByTestId('validate-iwxxm-report')).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByTestId('validate-iwxxm-status')).toBeVisible();
  });
});
