/**
 * UI redesign phase 2 — real-world report regressions on the new Convert page.
 *
 * Carries over the reports of the retired workbench specs: Belize multiline
 * TAF (harvest 0003), CMO TTPP heading TAF with change groups, CMO KKCI
 * oceanic SIGMET, the thin YUDD SIGMET, the SRQ reference lookup SIGMET
 * (UJ-079), KJFK METAR/SPECI (UJ-005), and the 375px no-overflow check.
 *
 * [Corpus: product §F6 §F20 §F23] [Corpus: journeys UJ-005 UJ-079] [Corpus: tests TC-UIR-304]
 */
import { expect, test, type Page } from '@playwright/test';

import { openPublicConverter } from './playwright-e2e-helpers';

/** Choose the report type in Convert settings. */
async function chooseType(page: Page, type: string): Promise<void> {
  await page.getByTestId('convert-settings-cog').click();
  await page.getByRole('dialog').getByTestId('product-type-select').selectOption(type);
  await page.getByRole('dialog').getByTestId('convert-options-done').click();
}

/** Convert a report and return the IWXXM text, or null when it failed. */
async function convertAndRead(
  page: Page,
  tac: string,
  type?: string,
): Promise<string | null> {
  if (type) await chooseType(page, type);
  await page.getByTestId('tac-editor').fill(tac);
  await page.getByTestId('convert-button').click();
  const result = page.getByTestId('convert-result');
  const failed = page.getByTestId('convert-failed');
  await expect(result.or(failed)).toBeVisible({ timeout: 45_000 });
  if (await failed.isVisible()) {
    return null;
  }
  await page.getByTestId('convert-acc-xml').click();
  return page.getByTestId('iwxxm-preview-xml').innerText();
}

const CASES = [
  {
    name: 'Belize multiline TAF converts as one forecast',
    tac: 'TAF MZBZ 301500Z 3018/0118 11007KT 9999 SCT023\nPROB30 TEMPO 3018/3021 TS FEW012CB\nPROB30 TEMPO 0106/0115 5000 SHRA BKN015=',
    expect: ['iwxxm:TAF', 'MZBZ'],
  },
  {
    name: 'CMO TTPP TAF with heading and change groups',
    tac: 'FTCA31 TTPP 081600\nTAF TTPP 081600Z 0818/0918 10012KT 9999 SCT022 BECMG 0900/0902 08005KT\nPROB40 TEMPO 0906/0912 7000 SHRA FEW012CB=',
    expect: ['iwxxm:TAF', 'changeForecast'],
  },
  {
    name: 'CMO KKCI oceanic SIGMET keeps its sequence',
    tac:
      'WSNT01 KKCI 182248\nSIGA0A\nKZWY KZMA SIGMET ALFA 12 VALID 182248/190248 KKCI-\n' +
      'NEW YORK OCEANIC FIR MIAMI OCEANIC FIR FRQ TS OBS AT 2248Z WI\n' +
      'N2920 W07407 - N2910 W07210 - N2323 W06959 - N2316 W07234 - N2920 W07407. TOP FL360. MOV SSW 10KT. NC.',
    type: 'SIGMET',
    expect: ['sequenceNumber'],
  },
  {
    name: 'KJFK METAR in statute miles (UJ-005)',
    tac: 'METAR KJFK 121251Z 24016G28KT 3SM -RA BR BKN020 OVC040 14/11 A2990=',
    expect: ['iwxxm:METAR', 'KJFK'],
  },
  {
    name: 'KJFK SPECI (UJ-005)',
    tac: 'SPECI KJFK 122045Z 18012KT 5SM 15/07 A3005=',
    expect: ['iwxxm:SPECI'],
  },
  {
    name: 'SRQ SIGMET resolves through the reference lookup (UJ-079)',
    tac: 'YUDD SIGMET 6 VALID 101200/101600 YUSO-\nYUDD SHANLON FIR/UIR SEV ICE FCST FROM SRQ MOV NE 30KT NC=',
    type: 'SIGMET',
    expect: ['iwxxm:SIGMET'],
  },
] as const;

test.describe('Convert regressions (UI redesign phase 2)', () => {
  test.beforeEach(async ({ page }) => {
    await openPublicConverter(page);
  });

  for (const item of CASES) {
    test(item.name, async ({ page }) => {
      const xml = await convertAndRead(
        page,
        item.tac,
        'type' in item ? item.type : undefined,
      );
      expect(xml).not.toBeNull();
      for (const fragment of item.expect) {
        expect(xml).toContain(fragment);
      }
    });
  }

  test('a thin SIGMET either converts or says where it stopped', async ({ page }) => {
    const xml = await convertAndRead(
      page,
      'YUDD SIGMET 2 VALID 101200/101600 YUSO-\nYUDD SHANLON FIR/UIR OBSC TS FCST TOP FL390 MOV E 20KT WKN=',
      'SIGMET',
    );
    if (xml === null) {
      await expect(page.getByTestId('convert-failed')).toContainText(
        'No IWXXM was made.',
      );
    } else {
      expect(xml).toContain('iwxxm:SIGMET');
    }
  });

  test('a heading with no report fails with a reason', async ({ page }) => {
    await chooseType(page, 'TAF');
    await page.getByTestId('tac-editor').fill('FTCA31 TTPP 081600\n');
    await page.getByTestId('convert-button').click();
    await expect(page.getByRole('alert')).toHaveText(
      'There is no report after the bulletin heading.',
    );
    // Opposite state: convertAndRead, used by the other tests here, finds this panel.
    await expect(page.getByTestId('convert-result')).toHaveCount(0);
  });

  test('375px Convert does not scroll sideways', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.reload();
    await expect(page.getByTestId('convert-shell')).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('320px Convert buttons break labels only between words', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.reload();
    await expect(page.getByTestId('convert-shell')).toBeVisible();
    // Each word of each label stays on one line ("CONVE RT" was the bug).
    const split = await page.evaluate(() => {
      const broken: string[] = [];
      for (const button of document.querySelectorAll('.wp-in-actions > .wp-btn')) {
        const walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const text = node.textContent ?? '';
          for (const match of text.matchAll(/\S+/g)) {
            const range = document.createRange();
            range.setStart(node, match.index);
            range.setEnd(node, match.index + match[0].length);
            const tops = new Set(
              [...range.getClientRects()].map((rect) => Math.round(rect.top)),
            );
            if (tops.size > 1) broken.push(match[0]);
          }
        }
      }
      return broken;
    });
    expect(split).toEqual([]);
  });
});
