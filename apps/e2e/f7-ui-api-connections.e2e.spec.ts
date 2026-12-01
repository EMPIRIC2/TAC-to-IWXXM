/**
 * F7 UI↔API connection-point integration (S011 / EV-008).
 *
 * Asserts each workbench surface talks to the correct API path with the fields
 * the frontend client sends (product, preview, multipart TAC). Responses are
 * fulfilled with shapes from apps/frontend/src/utils/api.ts so UI wiring is
 * exercised end-to-end without depending on a live convert engine.
 *
 * Spec: docs/test-plan.md TC-F7-001–005; docs/api-contract.md; F21 IndexedDB (UJ-018).
 */
import { expect, test, type Page, type Request } from '@playwright/test';
import {
  openConvertDecoderTab,
  openConvertSettings,
  openConverterForE2e,
} from './playwright-e2e-helpers';

const METAR_TAC = 'METAR KJFK 121251Z 24016G28KT 3SM -RA BR BKN020 OVC040 14/11 A2990';
const BAD_TAC = 'METAR XXXX NOT_A_REAL_REPORT GARBAGE=';

type Captured = {
  lint: Request[];
  decode: Request[];
  convert: Request[];
  sessions: Request[];
};

async function wireF7ApiStubs(page: Page): Promise<Captured> {
  const captured: Captured = {
    lint: [],
    decode: [],
    convert: [],
    sessions: [],
  };

  await page.route('**/api/v1/lint-tac', async (route) => {
    captured.lint.push(route.request());
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: false,
        issues: [
          {
            severity: 'error',
            code: 'conn_span',
            message: 'Connection-point lint span',
            start: 0,
            end: 5,
          },
        ],
        fixes: [],
        product: 'METAR',
      }),
    });
  });

  await page.route('**/api/v1/decode-tac', async (route) => {
    captured.decode.push(route.request());
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        product: 'METAR',
        segments: [
          {
            start: 0,
            end: 5,
            code: 'METAR',
            explanation: 'Report type',
          },
        ],
        residuals: [],
      }),
    });
  });

  await page.route('**/api/v1/convert', async (route) => {
    captured.convert.push(route.request());
    const postData = route.request().postData() ?? '';
    const preview = postData.includes('name="preview"') && postData.includes('true');
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        results: preview
          ? [
              {
                name: 'preview.xml',
                content: '<?xml version="1.0"?><iwxxm:METAR/>',
                source: 'manual',
                size_bytes: 40,
              },
            ]
          : [],
        errors: preview ? [] : ['parse failed'],
        issues: preview
          ? [
              {
                severity: 'critical',
                code: 'MISSING_VISIBILITY',
                message: 'This METAR is missing visibility or CAVOK.',
              },
            ]
          : [],
        total_processed: 1,
        successful: preview ? 1 : 0,
        failed: preview ? 0 : 1,
        ok: preview ? false : undefined,
        failed_spans: preview
          ? [
              {
                start: 6,
                end: 10,
                code: 'MISSING_VISIBILITY',
                message: 'This METAR is missing visibility or CAVOK.',
              },
            ]
          : [],
      }),
    });
  });

  // F21: work-sessions API is gone — capture any accidental calls (expect zero).
  await page.route('**/api/v1/work-sessions**', async (route) => {
    captured.sessions.push(route.request());
    await route.fulfill({ status: 404, body: 'not found' });
  });

  return captured;
}

async function postDataIncludes(
  request: Request,
  field: string,
  value?: string,
): Promise<boolean> {
  const data = request.postData() ?? '';
  if (!data.includes(`name="${field}"`)) {
    return false;
  }
  if (value === undefined) {
    return true;
  }
  return data.includes(value);
}

test.describe('F7 UI↔API connection points', () => {
  test('lint-tac + decode-tac fired with product after editor input', async ({
    page,
  }) => {
    const captured = await wireF7ApiStubs(page);
    await openConverterForE2e(page);
    await openConvertSettings(page);
    await page.locator('#param-product').selectOption('METAR');

    const editor = page.getByLabel('Enter METAR data manually', { exact: true });
    await editor.click();
    await editor.fill(METAR_TAC);

    await expect.poll(() => captured.lint.length, { timeout: 5000 }).toBeGreaterThan(0);
    await expect
      .poll(() => captured.decode.length, { timeout: 5000 })
      .toBeGreaterThan(0);

    const lintReq = captured.lint.at(-1)!;
    const decodeReq = captured.decode.at(-1)!;
    expect(lintReq.method()).toBe('POST');
    expect(decodeReq.method()).toBe('POST');
    expect(lintReq.url()).toContain('/api/v1/lint-tac');
    expect(decodeReq.url()).toContain('/api/v1/decode-tac');
    expect(await postDataIncludes(lintReq, 'manual_text')).toBe(true);
    expect(await postDataIncludes(decodeReq, 'manual_text')).toBe(true);
    expect(await postDataIncludes(decodeReq, 'product', 'METAR')).toBe(true);

    await openConvertDecoderTab(page);
    await expect(page.getByTestId('decode-panel')).toBeVisible();
    await expect(page.getByTestId('tac-editor')).toHaveAttribute(
      'data-issue-span-count',
      '1',
    );
  });

  test('soft-preview convert sends preview=true and shows Failed-TAC cue', async ({
    page,
  }) => {
    const captured = await wireF7ApiStubs(page);
    await openConverterForE2e(page);
    await openConvertSettings(page);
    const softToggle = page.getByTestId('soft-preview-toggle');
    test.skip(
      !(await softToggle.isVisible().catch(() => false)),
      'Soft-preview operator UI is off (FR-043); hard-convert cue covered below',
    );
    await softToggle.check();

    const editor = page.getByLabel('Enter METAR data manually', { exact: true });
    await editor.fill(BAD_TAC);
    await page.getByTestId('convert-button').click();

    await expect
      .poll(() => captured.convert.length, { timeout: 10000 })
      .toBeGreaterThan(0);
    const convertReq = captured.convert.at(-1)!;
    expect(convertReq.url()).toContain('/api/v1/convert');
    expect(await postDataIncludes(convertReq, 'preview', 'true')).toBe(true);
    await expect(page.getByTestId('failed-tac-cue')).toBeVisible({
      timeout: 10000,
    });
    // Soft-preview incomplete visibility must surface catalogued codes (TC-F7-003).
    // Prefer testid over ambiguous text locators (#1436 first-locator ban).
    await expect(page.getByTestId('iwxxm-preview-soft-fail')).toContainText(
      /MISSING_VISIBILITY/i,
      { timeout: 10000 },
    );
  });

  test('Belize incomplete TAF issue time soft-preview shows INCOMPLETE_ISSUE_TIME', async ({
    page,
  }) => {
    const truncatedTaf = 'TAF MZBZ 15055Z 1512/1618 09010KT 9999 FEW020 SCT040=';
    await page.route('**/api/v1/lint-tac', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: false,
          issues: [
            {
              severity: 'error',
              code: 'INCOMPLETE_ISSUE_TIME',
              message:
                "This TAF issue time '15055Z' is incomplete. Use ddhhmmZ (six digits plus Z).",
              start: 9,
              end: 15,
            },
          ],
          fixes: [],
          product: 'TAF',
        }),
      });
    });
    await page.route('**/api/v1/decode-tac', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ product: 'TAF', segments: [], residuals: [] }),
      });
    });
    await page.route('**/api/v1/convert', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          results: [
            {
              name: 'preview.xml',
              content: '<?xml version="1.0"?><iwxxm:TAF/>',
              source: 'manual',
              size_bytes: 40,
            },
          ],
          errors: [],
          issues: [],
          total_processed: 1,
          successful: 1,
          failed: 0,
          ok: false,
          failed_spans: [
            {
              start: 9,
              end: 15,
              code: 'INCOMPLETE_ISSUE_TIME',
              message:
                "This TAF issue time '15055Z' is incomplete. Use ddhhmmZ (six digits plus Z).",
            },
          ],
        }),
      });
    });

    await openConverterForE2e(page);
    await openConvertSettings(page);
    await page.locator('#param-product').selectOption('TAF');
    const softToggle = page.getByTestId('soft-preview-toggle');
    test.skip(
      !(await softToggle.isVisible().catch(() => false)),
      'Soft-preview operator UI is off (FR-043); hard-convert cue covered below',
    );
    await softToggle.check();
    const editor = page.getByLabel('Enter METAR data manually', { exact: true });
    await editor.fill(truncatedTaf);
    await page.getByTestId('convert-button').click();

    const cue = page.getByTestId('failed-tac-cue');
    await expect(cue).toBeVisible({ timeout: 10000 });
    await expect(cue).toContainText(/INCOMPLETE_ISSUE_TIME/i);
    await expect(cue).toContainText(/15055Z/);
  });

  test('hard convert TRANSLATION_FAILED quarantine shows Failed-TAC cue', async ({
    page,
  }) => {
    const incompleteTaf = 'TAF MZBZ 15055Z 1512/1618 09010KT 9999 FEW020 SCT040=';
    await page.route('**/api/v1/lint-tac', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          issues: [],
          fixes: [],
          product: 'TAF',
        }),
      });
    });
    await page.route('**/api/v1/decode-tac', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ product: 'TAF', segments: [], residuals: [] }),
      });
    });
    await page.route('**/api/v1/convert', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          results: [
            {
              name: 'manual_input.xml',
              content:
                '<?xml version="1.0"?><iwxxm:TAF translationFailedTAC="TAF MZBZ 15055Z"/>',
              tac_input: incompleteTaf,
              source: 'manual',
              size_bytes: 80,
            },
          ],
          errors: [],
          issues: [
            {
              severity: 'warning',
              code: 'TRANSLATION_FAILED',
              message:
                'Convert could not build an operational IWXXM report from this TAC.',
            },
            {
              severity: 'error',
              code: 'INCOMPLETE_ISSUE_TIME',
              message:
                "This TAF issue time '15055Z' is incomplete. Use ddhhmmZ (six digits plus Z).",
              start: 9,
              end: 15,
            },
          ],
          total_processed: 1,
          successful: 1,
          failed: 0,
          ok: true,
          failed_spans: [],
        }),
      });
    });

    await openConverterForE2e(page);
    await openConvertSettings(page);
    await page.locator('#param-product').selectOption('TAF');
    const editor = page.getByLabel('Enter METAR data manually', { exact: true });
    await editor.fill(incompleteTaf);
    await page.getByTestId('convert-button').click();

    const cue = page.getByTestId('failed-tac-cue');
    await expect(cue).toBeVisible({ timeout: 10000 });
    await expect(cue).toContainText(/TRANSLATION_FAILED|INCOMPLETE_ISSUE_TIME/i);
    await expect(page.getByTestId('tac-editor')).toHaveAttribute(
      'data-failed-tac',
      'true',
    );
  });

  test('UJ-018: IndexedDB autosave does not call work-sessions API', async ({
    page,
  }) => {
    const captured = await wireF7ApiStubs(page);
    await openConverterForE2e(page);

    const editor = page.getByLabel('Enter METAR data manually', { exact: true });
    await editor.fill(METAR_TAC);

    await expect(page.getByTestId('autosave-indicator')).toContainText(/saved/i, {
      timeout: 10_000,
    });
    expect(captured.sessions).toEqual([]);
  });
});
