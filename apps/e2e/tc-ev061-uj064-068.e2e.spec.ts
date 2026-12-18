/**
 * EV-061 T2 local Playwright — UJ-064..068 (#1010–#1014).
 *
 * Spec: docs/test-plan.md TC-EV061-1010..1014; docs/user-journeys.md UJ-064..068.
 * [Corpus: product §F7] [Corpus: product §F2] [Corpus: product §F6] [Corpus: product §F9]
 * [Corpus: product §F10] [Corpus: product §F15] [Corpus: journeys] [Corpus: tests] [Corpus: api]
 *
 * Live H4–H5 remains 12/13. UJ-DEV-009 (#1015) is CI-only (see 09-qa / promote-gate tests).
 */
import { expect, test, type APIRequestContext } from '@playwright/test';
import {
  fillManualTac,
  openConversionSteps,
  openConvertSettings,
  openPublicConverter,
  playwrightApiFetch,
  selectInputMode,
} from './playwright-e2e-helpers';

const AHL_WELL_FORMED = `SAUS31 KZNY 121200
METAR KJFK 121151Z 18008KT 10SM FEW250 22/14 A3012=
METAR KLGA 121151Z 18008KT 10SM SCT040 21/13 A3010=
`;

const AHL_SPECI_WELL_FORMED = `SPUS31 KZNY 122045
SPECI KJFK 122045Z 18012KT 5SM 15/07 A3005=
`;

const AHL_MALFORMED = `QQUS31 KZNY 121200
METAR KJFK 121151Z 18008KT 10SM FEW250 22/14 A3012=
`;

/**
 * IWXXM METAR with aerodrome, wind, and temperature.
 * Must produce decode segments on every validate run. Zero segments fail this spec.
 * The document still starts with an XML declaration so a raw dump fails the row check.
 */
const DECODE_ROWS_IWXXM = `<?xml version="1.0" encoding="UTF-8"?>
<iwxxm:METAR xmlns:iwxxm="http://icao.int/iwxxm/2025-2"
    xmlns:xlink="http://www.w3.org/1999/xlink"
    xmlns:gml="http://www.opengis.net/gml/3.2"
    xmlns:aixm="http://www.aixm.aero/schema/5.1.1"
    gml:id="metar.basic.kjfk"
    reportStatus="NORMAL"
    permissibleUsage="OPERATIONAL"
    automatedStation="false">
  <iwxxm:issueTime>
    <gml:TimeInstant gml:id="t.issue">
      <gml:timePosition>2023-06-23T17:51:00Z</gml:timePosition>
    </gml:TimeInstant>
  </iwxxm:issueTime>
  <iwxxm:aerodrome>
    <aixm:AirportHeliport gml:id="ad.kjfk">
      <aixm:timeSlice>
        <aixm:AirportHeliportTimeSlice gml:id="ad.ts.kjfk">
          <gml:validTime/>
          <aixm:interpretation>SNAPSHOT</aixm:interpretation>
          <aixm:designator>KJFK</aixm:designator>
          <aixm:locationIndicatorICAO>KJFK</aixm:locationIndicatorICAO>
        </aixm:AirportHeliportTimeSlice>
      </aixm:timeSlice>
    </aixm:AirportHeliport>
  </iwxxm:aerodrome>
  <iwxxm:observationTime>
    <gml:TimeInstant gml:id="t.obs">
      <gml:timePosition>2023-06-23T17:51:00Z</gml:timePosition>
    </gml:TimeInstant>
  </iwxxm:observationTime>
  <iwxxm:observation>
    <iwxxm:MeteorologicalAerodromeObservation gml:id="obs.1" cloudAndVisibilityOK="false">
      <iwxxm:airTemperature uom="Cel">15.0</iwxxm:airTemperature>
      <iwxxm:dewpointTemperature uom="Cel">7.0</iwxxm:dewpointTemperature>
      <iwxxm:qnh uom="hPa">1017.6</iwxxm:qnh>
      <iwxxm:surfaceWind>
        <iwxxm:AerodromeSurfaceWind variableWindDirection="false">
          <iwxxm:meanWindDirection uom="deg">180</iwxxm:meanWindDirection>
          <iwxxm:meanWindSpeed uom="[kn_i]">12</iwxxm:meanWindSpeed>
        </iwxxm:AerodromeSurfaceWind>
      </iwxxm:surfaceWind>
      <iwxxm:visibility>
        <iwxxm:AerodromeHorizontalVisibility>
          <iwxxm:prevailingVisibility uom="m">10000</iwxxm:prevailingVisibility>
          <iwxxm:prevailingVisibilityOperator>ABOVE</iwxxm:prevailingVisibilityOperator>
        </iwxxm:AerodromeHorizontalVisibility>
      </iwxxm:visibility>
    </iwxxm:MeteorologicalAerodromeObservation>
  </iwxxm:observation>
</iwxxm:METAR>`;

async function convertBulletin(
  request: APIRequestContext,
  text: string,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const response = await playwrightApiFetch(request, '/api/v1/convert-bulletin', {
    method: 'POST',
    multipart: { manual_text: text, product: 'METAR' },
    timeout: 60_000,
  });
  return {
    status: response.status(),
    body: (await response.json()) as Record<string, unknown>,
  };
}

test.describe('EV-061 T2 — UJ-064 Validate IWXXM decode', () => {
  test('UJ-064: validate mode shows report and required decode rows', async ({
    page,
  }) => {
    await openPublicConverter(page);
    // Empty hero removed — input modes live under Settings.
    await selectInputMode(page, 'validate_iwxxm');
    await expect(page.getByTestId('validate-iwxxm-help')).toBeVisible();
    // Validate rejects product=auto; pin METAR for the IWXXM METAR sample.
    await page.getByTestId('product-type-select').selectOption('METAR');
    const editor = page.getByLabel('Enter IWXXM XML manually', { exact: true });
    await editor.click();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
    await page.keyboard.insertText(DECODE_ROWS_IWXXM);
    await page.getByRole('button', { name: 'Validate IWXXM XML', exact: true }).click();
    await expect(page.getByTestId('validate-iwxxm-report')).toBeVisible({
      timeout: 60_000,
    });
    const segments = page.getByTestId('decode-segments');
    await expect(segments).toBeVisible();
    await expect(segments).not.toContainText('<?xml');
  });
});

function codeFromBulletinDetail(detail: unknown): string | undefined {
  const typed = detail as { code?: string } | string | undefined;
  return typeof typed === 'object' && typed !== null ? typed.code : undefined;
}

test.describe('EV-061 T2 — UJ-065 AHL decode + convert', () => {
  test('UJ-065: AHL convert shows bulletin summary', async ({ page }) => {
    await openPublicConverter(page);
    // Empty hero removed — input modes live under Settings.
    await selectInputMode(page, 'ahl_bulletin');
    await fillManualTac(page, AHL_WELL_FORMED);
    await page.getByTestId('convert-button').click();
    await expect(page.getByTestId('bulletin-summary')).toBeVisible({ timeout: 60_000 });
    await expect(page.getByTestId('bulletin-summary')).toContainText(/2 report/i);
  });

  test('bulletin detail code reads an object and ignores a string or a missing detail', () => {
    expect(codeFromBulletinDetail({ code: 'INVALID_AHL' })).toBe('INVALID_AHL');
    expect(codeFromBulletinDetail({})).toBeUndefined();
    expect(codeFromBulletinDetail(undefined)).toBeUndefined();
    expect(codeFromBulletinDetail('INVALID_AHL')).toBeUndefined();
  });

  test('UJ-065: convert-bulletin malformed AHL → INVALID_AHL', async ({ request }) => {
    const { status, body } = await convertBulletin(request, AHL_MALFORMED);
    expect([400, 422]).toContain(status);
    const code = codeFromBulletinDetail(body.detail);
    expect(code ?? JSON.stringify(body)).toMatch(/INVALID_AHL/);
  });

  test('UJ-065: SA* AHL convert-bulletin succeeds', async ({ request }) => {
    const { status, body } = await convertBulletin(request, AHL_WELL_FORMED);
    expect(status).toBe(200);
    const meta = body.bulletin_meta as
      | { tt?: string; report_count?: number }
      | undefined;
    expect(meta?.tt ?? '').toMatch(/^SA$/i);
    expect(meta?.report_count ?? 0).toBeGreaterThanOrEqual(1);
    const results = body.results as Array<{ ok?: boolean }> | undefined;
    expect((results ?? []).some((row) => row.ok === true)).toBe(true);
  });

  test('UJ-065: SP* SPECI AHL convert-bulletin succeeds', async ({ request }) => {
    const response = await playwrightApiFetch(request, '/api/v1/convert-bulletin', {
      method: 'POST',
      multipart: { manual_text: AHL_SPECI_WELL_FORMED, product: 'SPECI' },
      timeout: 60_000,
    });
    expect(response.status()).toBe(200);
    const body = (await response.json()) as {
      bulletin_meta?: { tt?: string; report_count?: number };
      results?: Array<{ ok?: boolean; xml?: string; content?: string }>;
    };
    expect(body.bulletin_meta?.tt ?? '').toMatch(/^SP$/i);
    expect(body.bulletin_meta?.report_count ?? 0).toBeGreaterThanOrEqual(1);
    expect((body.results ?? []).some((row) => row.ok === true)).toBe(true);
  });
});

test.describe('EV-061 T2 — UJ-066 / UJ-067 converter bars', () => {
  test('UJ-066/067: product-profile + params bars visible in Settings at 1280px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openPublicConverter(page);
    await fillManualTac(page, 'METAR KJFK');
    await openConvertSettings(page);
    const productBar = page.getByTestId('product-profile-bar');
    const paramsBar = page.getByTestId('conversion-params-bar');
    await expect(productBar).toBeVisible();
    await expect(paramsBar).toBeVisible();
    await expect(page.getByTestId('product-type-select')).toBeVisible();
    await expect(page.getByTestId('convert-open-preferences-steps')).toBeVisible();
    // Product bar is wrap-capable at ≥1024. Params bar stacks in Settings.
    await expect(productBar).toHaveCSS('flex-wrap', 'wrap');
    await expect(paramsBar).toHaveCSS('flex-wrap', 'nowrap');
  });

  // Library pickers: Preferences › Converting › Conversion steps. [Corpus: fr FR-099]
  test('UJ-067: Preferences shows the conversion-step library pickers', async ({
    page,
  }) => {
    await openPublicConverter(page);
    await openConversionSteps(page);
    await expect(page.getByTestId('conversion-library-select')).toBeVisible();
    await expect(page.getByTestId('reset-wmo-library-defaults')).toBeVisible();
    // A change applies at once: nothing waits for Save.
    await page
      .getByTestId('conversion-library-select')
      .selectOption('LIB.CONVERSION.ICAO_2025');
    await expect(page.getByTestId('preferences-conversion-steps')).toContainText(
      'Conversion steps updated.',
    );
    await expect(page.getByTestId('prefs-dirty')).toHaveText('No unsaved changes');
  });

  test('UJ-066: Settings bars remain usable below 1024px', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 800 });
    await openPublicConverter(page);
    await fillManualTac(page, 'METAR KJFK');
    await openConvertSettings(page);
    await expect(page.getByTestId('product-profile-bar')).toBeVisible();
    await expect(page.getByTestId('conversion-params-bar')).toBeVisible();
  });
});

test.describe('EV-061 T2 — UJ-068 Lint & validation catalog', () => {
  test('UJ-068: catalog tab lists codes with working source links', async ({
    page,
  }) => {
    await openPublicConverter(page);
    await page.getByTestId('shell-nav-catalog').click();
    await expect(page.getByTestId('lint-validation-catalog-page')).toBeVisible({
      timeout: 30_000,
    });
    const list = page.getByTestId('lint-validation-catalog-list');
    await expect(list).toBeVisible({ timeout: 45_000 });
    const links = list.locator('a[href]');
    expect(await links.count()).toBeGreaterThan(0);
    const hrefs = await links.evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute('href') ?? ''),
    );
    for (const href of hrefs) {
      expect(href).toMatch(/^https?:\/\//);
      expect(href).not.toMatch(/codes\.wmo\.int\/49-2/);
    }
    // Operator copy must not leak planning ids (EV-048).
    const pageText = await page.getByTestId('lint-validation-catalog-page').innerText();
    expect(pageText).not.toMatch(/\[Corpus:|EV-061|UJ-068|ADR-|TC-EV061/);
  });

  test('TC-F7-045: OUTPUT_VALIDATION_WARNING is findable under IWXXM validation', async ({
    page,
  }) => {
    await openPublicConverter(page);
    await page.getByTestId('shell-nav-catalog').click();
    await expect(page.getByTestId('lint-validation-catalog-page')).toBeVisible({
      timeout: 30_000,
    });
    // Phase 3: the family filter sits behind Filters; rules are in level
    // groups that open on click. [Corpus: fr FR-103]
    await page.getByTestId('rules-filters-toggle').click();
    await page
      .getByTestId('lint-validation-catalog-family-filter')
      .selectOption('iwxxm');
    await page
      .getByTestId('lint-validation-catalog-search')
      .fill('OUTPUT_VALIDATION_WARNING');
    await page
      .getByTestId('rules-group-warning')
      .locator('button[aria-expanded]')
      .first()
      .click();
    const entry = page.getByTestId(
      'lint-validation-catalog-entry-OUTPUT_VALIDATION_WARNING',
    );
    await expect(entry).toBeVisible({ timeout: 45_000 });
    await entry.getByRole('button').first().click();
    const detail = page.getByTestId('lint-validation-catalog-detail');
    await expect(detail).toContainText(/when it fires/i);
    await expect(detail).toContainText(/publish/i);
  });
});
