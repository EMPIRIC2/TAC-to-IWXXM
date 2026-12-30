/**
 * UI redesign phase 2 — Convert end to end against the real local API.
 *
 * Paste and convert each example (METAR, SPECI, TAF, SIGMET), a failing
 * report (what is wrong and Fix), Validate IWXXM, Download, ZIP, several
 * reports, upload (TAC and IWXXM), Report options, Recent work, Stop
 * mid-convert, and the offline state with Try again. Form and Guided are in
 * ui-forms-convert.e2e.spec.ts.
 *
 * [Corpus: fr FR-085 FR-086] [Corpus: journeys UJ-UIR-201] [Corpus: tests TC-UIR-301]
 */
import { expect, test, type Page } from '@playwright/test';

import { openPublicConverter, readIwxxmInResults } from './playwright-e2e-helpers';

/** Title after validation when XSD and Schematron both ran (TC-VAL-STRICT-010). */
const CHECKED_TITLE =
  /Passed — IWXXM ready to send|Partly checked — \d+ Schematron rules? not evaluated/;

const EXAMPLES = [
  ['METAR', 'METAR TTPP 241200Z'],
  ['SPECI', 'SPECI TTPP 241217Z'],
  ['TAF', 'TAF TTPP 241130Z'],
  ['SIGMET', 'TTZP SIGMET 2'],
] as const;

const BAD_METAR = 'METAR TTPP 1118Z 09012KT 9999 FEW022 31/24 Q1013=';

/** IWXXM METAR whose Validate answer carries readable decode rows (UJ-064). */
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

const TWO_REPORTS =
  'METAR TTPP 111800Z 09012KT 9999 FEW022 31/24 Q1013=\nMETAR TBPB 111800Z 10010KT 9999 SCT020 29/23 Q1012=';

/** Report type of the input panel. */
function typeSelect(page: Page) {
  return page.getByRole('combobox', { name: 'Report type', exact: true });
}

/** Require the report type picker (#1439: a missing picker fails the test). */
async function requireF6ePickers(page: Page): Promise<void> {
  await expect(page.locator('#convert-report-type')).toBeVisible();
}

/** Press Tab until a control has focus. */
async function tabTo(page: Page, testId: string): Promise<void> {
  for (let i = 0; i < 12; i += 1) {
    await page.keyboard.press('Tab');
    const now = await page.evaluate(
      () => (document.activeElement as HTMLElement | null)?.dataset.testid,
    );
    if (now === testId) return;
  }
  throw new Error(`Tab does not reach ${testId}`);
}

/** Type a report into the editor. */
async function typeReport(page: Page, text: string): Promise<void> {
  await page.getByTestId('tac-editor').fill(text);
}

/** Wait for the converted result panel. */
async function expectConverted(page: Page): Promise<void> {
  await expect(page.getByTestId('convert-result')).toHaveAttribute(
    'data-stage',
    'converted',
    { timeout: 45_000 },
  );
  await expect(
    page.getByRole('heading', {
      name: 'Converted. IWXXM is not validated yet',
      exact: true,
    }),
  ).toBeVisible();
}

test.describe('Convert (UI redesign phase 2)', () => {
  test.beforeEach(async ({ page }) => {
    await openPublicConverter(page);
  });

  test('shows the draft state', async ({ page }) => {
    await expect(
      page.getByRole('heading', { level: 1, name: 'Convert', exact: true }),
    ).toBeVisible();
    await expect(page.getByTestId('convert-result-empty')).toHaveText(
      'The result appears here after you convert.',
    );
    await expect(page.getByTestId('convert-download-latest')).toBeDisabled();
  });

  for (const [type, start] of EXAMPLES) {
    test(`converts the ${type} example and validates it`, async ({ page }) => {
      await page.getByTestId('convert-examples').selectOption(type);
      await expect(page.getByTestId('tac-editor')).toHaveValue(new RegExp(start));
      await expect(typeSelect(page)).toHaveValue(type);
      await page.getByTestId('convert-button').click();
      await expectConverted(page);
      await page.getByTestId('validate-iwxxm-report').click();
      await expect(page.getByTestId('convert-result')).toHaveAttribute(
        'data-stage',
        'valid',
        { timeout: 60_000 },
      );
      // TC-VAL-STRICT-010: XSD and Schematron both ran. The title says "Partly
      // checked" while the server leaves some Schematron rules unevaluated.
      await expect(page.getByTestId('convert-status-strip')).toContainText(
        CHECKED_TITLE,
      );
      const steps = page.getByTestId('convert-validation-steps').locator('li');
      await expect(steps).toHaveCount(5);
      // Opposite state: a server without the validator shows "skipped on this server".
      await expect(steps.filter({ hasText: 'skipped on this server' })).toHaveCount(0);
      expect(await readIwxxmInResults(page)).toContain(`iwxxm:${type}`);
    });
  }

  test('says what is wrong with a failing report and Fix goes to it', async ({
    page,
  }) => {
    await typeReport(page, BAD_METAR);
    await page.getByTestId('convert-button').click();
    const row = page.getByTestId('convert-row');
    await expect(row).toHaveAttribute('data-state', 'failed', { timeout: 45_000 });
    await expect(row).toContainText('six digits and Z');
    await expect(page.getByTestId('convert-status-strip')).toContainText(
      'Not converted',
    );
    await expect(page.getByTestId('convert-download-latest')).toBeDisabled();
    await row.getByRole('button', { name: 'Fix TTPP', exact: true }).click();
    const time = page.getByLabel('Day and time', { exact: true });
    await expect(time).toBeFocused();
    await expect(time).toHaveValue('1118Z');
  });

  test('downloads one file and all files as a ZIP', async ({ page }) => {
    await typeReport(page, TWO_REPORTS.split('\n')[0] as string);
    await page.getByTestId('convert-button').click();
    await expectConverted(page);
    const latest = page.waitForEvent('download');
    await page.getByTestId('convert-download-latest').click();
    expect((await latest).suggestedFilename()).toBe('METARTTP.xml');
    await typeReport(page, TWO_REPORTS);
    // The first report has its result, so only the second one is sent.
    await page.getByTestId('convert-button').click();
    await expect(page.getByTestId('convert-result')).toContainText('All 2 converted', {
      timeout: 45_000,
    });
    const second = page.waitForEvent('download');
    await page.getByTestId('convert-download-latest').click();
    expect((await second).suggestedFilename()).toBe('METARTBP_2.xml');
    await page.getByTestId('validate-iwxxm-report').click();
    await expect(page.getByTestId('download-zip-button')).toBeVisible({
      timeout: 90_000,
    });
    const zip = page.waitForEvent('download');
    await page.getByTestId('download-zip-button').click();
    expect((await zip).suggestedFilename()).toMatch(/^iwxxm_\d{12}\.zip$/);
  });

  test('converts several reports with a chosen file name', async ({ page }) => {
    await page.getByTestId('convert-settings-cog').click();
    const drawer = page.getByRole('dialog', { name: 'Report options', exact: true });
    await drawer.getByTestId('output-filename-input').fill('BATCH');
    await expect(drawer.getByText('Saves as BATCH.xml')).toBeVisible();
    await drawer.getByTestId('convert-options-done').click();
    await typeReport(page, TWO_REPORTS);
    await page.getByTestId('convert-button').click();
    await expect(page.getByTestId('convert-result')).toContainText('All 2 converted', {
      timeout: 45_000,
    });
    await page.getByTestId('convert-review-results').click();
    const reports = page.getByTestId('results-report-select').locator('option');
    await expect(reports).toHaveCount(2);
    await page.getByTestId('results-validate').click();
    await expect(page.getByTestId('results-download-xml')).toBeVisible({
      timeout: 60_000,
    });
    const download = page.waitForEvent('download');
    await page.getByTestId('results-download-xml').click();
    expect((await download).suggestedFilename()).toBe('BATCH_1.xml');
  });

  test('uploads a TAC file and an IWXXM file', async ({ page }) => {
    await requireF6ePickers(page);
    await page.getByTestId('convert-settings-cog').click();
    const drawer = page.getByRole('dialog', { name: 'Report options', exact: true });
    await drawer.getByTestId('convert-file-input').setInputFiles({
      name: 'speci.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(
        'SPECI TBPB 111823Z 10018G28KT 4000 TSRA BKN015CB 26/24 Q1011=',
      ),
    });
    await expect(page.getByTestId('tac-editor')).toHaveValue(/SPECI TBPB/);
    await drawer.getByTestId('convert-file-input').setInputFiles({
      name: 'bad.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF'),
    });
    await expect(drawer.getByTestId('convert-upload-error')).toHaveText(/not accepted/);
    await drawer.getByTestId('convert-options-done').click();
    await expect(typeSelect(page)).toHaveValue('SPECI');
    await page.getByTestId('convert-button').click();
    await expectConverted(page);
    const text = await readIwxxmInResults(page);
    await page.getByTestId('shell-nav-converter').click();
    await page.getByTestId('convert-settings-cog').click();
    await page
      .getByRole('dialog')
      .getByTestId('convert-file-input')
      .setInputFiles({
        name: 'speci.xml',
        mimeType: 'application/xml',
        buffer: Buffer.from(text),
      });
    await page.getByRole('dialog').getByTestId('convert-options-done').click();
    await expect(page.getByTestId('convert-row')).toContainText('speci.xml');
    await page.getByTestId('validate-iwxxm-report').click();
    await expect(page.getByTestId('convert-result')).toHaveAttribute(
      'data-stage',
      'valid',
      { timeout: 60_000 },
    );
  });

  test('lists Recent work and opens a report from it', async ({ page }) => {
    await page.getByTestId('convert-examples').selectOption('METAR');
    await page.getByTestId('convert-button').click();
    await expectConverted(page);
    await expect(page.getByTestId('convert-open-recent')).toHaveText('Recent (1)');
    await page.getByTestId('convert-new-tac').click();
    await expect(page.getByTestId('tac-editor')).toHaveValue('');
    await expect(page.getByTestId('convert-result-empty')).toBeVisible();
    await page.getByTestId('convert-open-recent').click();
    const drawer = page.getByRole('dialog', { name: 'Recent work', exact: true });
    await expect(drawer.getByTestId('convert-recent-item')).toHaveCount(1);
    await expect(drawer.getByTestId('convert-recent-item')).toContainText('TTPP');
    await expect(drawer.getByTestId('convert-recent-item')).toContainText('Finished');
    await drawer.getByTestId('convert-recent-item').click();
    await expect(page.getByTestId('tac-editor')).toHaveValue(/METAR TTPP 241200Z/);
    await page.getByTestId('convert-open-recent').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByTestId('convert-recent-close')).toBeFocused();
    await page.keyboard.press('Escape');
    // Opposite state: the drawer was open before Escape.
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByTestId('convert-open-recent').click();
    await page.getByTestId('convert-open-history').click();
    await expect(page).toHaveURL(/\/history$/);
  });

  test('stops a convert that is running', async ({ page }) => {
    await page.route('**/api/v1/convert', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 4_000));
      await route.continue().catch(() => undefined);
    });
    await page.getByTestId('convert-examples').selectOption('METAR');
    await page.getByTestId('convert-button').click();
    await expect(page.getByTestId('convert-row')).toHaveAttribute(
      'data-state',
      'working',
      { timeout: 20_000 },
    );
    await expect(page.getByTestId('convert-button')).toBeDisabled();
    await page.getByTestId('convert-stop').click();
    await expect(
      page.getByText('Stopped. Finished reports are kept.', { exact: true }),
    ).toBeVisible();
    await expect(page.getByTestId('convert-result-empty')).toBeVisible();
    await expect(page.getByTestId('tac-editor')).toHaveValue(/METAR TTPP/);
  });

  test('keeps the report when the service is unreachable and converts on Try again', async ({
    page,
  }) => {
    await page.route('**/api/v1/decode-tac', (route) =>
      route.abort('connectionrefused'),
    );
    await page.getByTestId('convert-examples').selectOption('TAF');
    await page.getByTestId('convert-button').click();
    const offline = page.getByTestId('convert-offline');
    await expect(offline).toBeVisible({ timeout: 20_000 });
    await expect(offline.getByRole('heading')).toHaveText(
      "Can't reach the conversion service",
    );
    await expect(offline).toContainText(
      'Your reports are kept. Try again continues with the ones left.',
    );
    await expect(page.getByTestId('convert-offline-facts')).toContainText(
      'NETWORK_ERROR',
    );
    await expect(page.getByTestId('tac-editor')).toHaveValue(/TAF TTPP/);
    await page.unroute('**/api/v1/decode-tac');
    await page.getByTestId('convert-try-again').click();
    await expectConverted(page);
  });

  test('UJ-064: an uploaded IWXXM file validates and shows the required decode rows', async ({
    page,
  }) => {
    await page.getByTestId('convert-settings-cog').click();
    await page
      .getByRole('dialog')
      .getByTestId('convert-file-input')
      .setInputFiles({
        name: 'kjfk.xml',
        mimeType: 'application/xml',
        buffer: Buffer.from(DECODE_ROWS_IWXXM),
      });
    await page.getByRole('dialog').getByTestId('convert-options-done').click();
    await expect(page.getByTestId('convert-row')).toContainText('kjfk.xml');
    await page.getByTestId('validate-iwxxm-report').click();
    await expect(page.getByTestId('convert-result')).toHaveAttribute(
      'data-stage',
      /valid|invalid/,
      { timeout: 60_000 },
    );
    await page.getByTestId('convert-review-results').click();
    await page.getByTestId('results-acc-values').click();
    const segments = page.getByTestId('decode-segments');
    await expect(segments).toBeVisible();
    await expect(segments).toContainText('Aerodrome');
    await expect(segments).not.toContainText('<?xml');
  });

  test('works with the keyboard alone', async ({ page }) => {
    await page.getByTestId('tac-editor').focus();
    await page.keyboard.type('METAR TTPP 111800Z 09012KT 9999 FEW022 31/24 Q1013=');
    await tabTo(page, 'convert-button');
    await page.keyboard.press('Enter');
    await expectConverted(page);
    await tabTo(page, 'validate-iwxxm-report');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('convert-result')).toHaveAttribute(
      'data-stage',
      'valid',
      { timeout: 60_000 },
    );
  });
});
