/**
 * EV-bridge T3 / H4–H5 — Convert library pickers (replaces EV-093 semantic/exchange chrome).
 *
 * Spec: docs/test-plan.md TC-EVBRIDGE-007; docs/user-journeys.md UJ-072g / UJ-069 deepen.
 * [Corpus: product §F7.w] [Corpus: journeys] [Corpus: tests]
 */
import { expect, test } from '@playwright/test';
import {
  openConvertLibraryPickers,
  openPublicConverter,
  selectInputMode,
} from './playwright-e2e-helpers';

const AHL_WELL_FORMED = `SAUS31 KZNY 121200
METAR KJFK 121151Z 18008KT 10SM FEW250 22/14 A3012=
`;

test.describe('EV-bridge — Convert library pickers (AHL)', () => {
  // App bug (phase 3): the conversion-step library pickers are no longer
  // rendered anywhere (Preferences dropped them; Convert Settings still links
  // "Change conversion steps in Preferences"). [Corpus: fr FR-099]
  test.fixme('TC-EVBRIDGE-007: Conversion + Dissemination library ids on AHL convert', async ({
    page,
  }) => {
    let postedConversion: string | null = null;
    let postedDissem: string | null = null;
    let postedSemantic: string | null = null;
    await page.route('**/api/v1/convert-bulletin', async (route) => {
      const body = route.request().postDataBuffer();
      if (body) {
        const text = body.toString('utf8');
        postedConversion =
          /name="conversion_library_id"\r?\n\r?\n([^\r\n]+)/.exec(text)?.[1] ?? null;
        postedDissem =
          /name="dissemination_library_id"\r?\n\r?\n([^\r\n]+)/.exec(text)?.[1] ?? null;
        postedSemantic =
          /name="semantic_profile"\r?\n\r?\n([^\r\n]+)/.exec(text)?.[1] ?? null;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          bulletin_meta: {
            ahl: 'SAUS31 KZNY 121200',
            report_count: 1,
            cccc: 'KZNY',
            yygggg: '121200',
          },
          exchange_profile: 'GLOBAL_AFS',
          results: [
            {
              report_index: 0,
              ok: true,
              tac_input: 'METAR KJFK 121151Z 18008KT 10SM FEW250 22/14 A3012=',
              xml: '<collect:MeteorologicalBulletin xmlns:collect="http://icao.int/iwxxm/collect/2025-2"/>',
              issues: [],
              fixes: [],
            },
          ],
        }),
      });
    });

    await openPublicConverter(page);
    await openConvertLibraryPickers(page);

    await page
      .getByTestId('conversion-library-select')
      .selectOption('LIB.CONVERSION.ICAO_2025');
    await page.getByTestId('shell-nav-converter').click();

    await selectInputMode(page, 'ahl_bulletin');
    const editor = page.getByTestId('tac-editor');
    await editor.click();
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
    await page.keyboard.insertText(AHL_WELL_FORMED);
    await page.getByTestId('convert-button').click();
    await expect(page.getByText(/bulletin:/i)).toBeVisible({ timeout: 60_000 });
    expect(postedConversion).toBe('LIB.CONVERSION.ICAO_2025');
    expect(postedDissem).toBe('LIB.DISSEMINATION.ICAO_2025');
    expect(postedSemantic).toBeNull();
  });
});
