/**
 * TC-UFB-088 — look of the new parts in each theme: the list with typed values
 * is a select of the site, and all text of the pages can be read.
 * [Corpus: tests TC-UFB-088] [Corpus: ui-style §Convert]
 */
import { expect, test, type Page } from '@playwright/test';

import { openPublicConverter } from './playwright-e2e-helpers';

const THEMES = ['light', 'dark', 'hc', 'hcd'] as const;
/** WCAG 2.1 AA: text, and large text. */
const CONTRAST = { normal: 4.5, large: 3 } as const;
const GOOD = 'METAR TTPP 241200Z 10012KT 9999 FEW018 29/24 Q1013=';
const BAD = 'METAR TBPB 241200Z 10012KT 9999 FEW01 29/24 Q1013=';

/** Open Convert in a theme. */
async function openIn(page: Page, theme: string): Promise<void> {
  await page.addInitScript((value) => localStorage.setItem('theme', value), theme);
  await openPublicConverter(page);
}

/** Texts of the page that are too weak on their background. */
async function weakTexts(page: Page): Promise<string[]> {
  return page.evaluate((limits) => {
    const pen = document.createElement('canvas').getContext('2d', {
      willReadFrequently: true,
    }) as CanvasRenderingContext2D;
    /** Colour on top of white or of another colour, as red, green and blue. */
    const paint = (colors: string[]) => {
      pen.fillStyle = 'white';
      pen.fillRect(0, 0, 1, 1);
      for (const color of colors) {
        pen.fillStyle = color;
        pen.fillRect(0, 0, 1, 1);
      }
      return Array.from(pen.getImageData(0, 0, 1, 1).data.slice(0, 3));
    };
    const light = (rgb: number[]) => {
      const [r, g, b] = rgb.map((part) => {
        const value = part / 255;
        return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      }) as [number, number, number];
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const hasOwnText = (element: Element) =>
      Array.from(element.childNodes).some(
        (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
      );
    const weak: string[] = [];
    for (const element of document.querySelectorAll('main *')) {
      const box = element.getBoundingClientRect();
      const isOff = element.closest(':disabled, [aria-disabled="true"]') !== null;
      // Text for screen readers only is 1 px wide.
      if (!hasOwnText(element) || box.width < 2 || box.height < 2 || isOff) {
        continue;
      }
      const under: string[] = [];
      for (let at: Element | null = element; at; at = at.parentElement) {
        under.unshift(getComputedStyle(at).backgroundColor);
      }
      const style = getComputedStyle(element);
      const back = light(paint(under));
      const front = light(paint([...under, style.color]));
      const ratio = (Math.max(back, front) + 0.05) / (Math.min(back, front) + 0.05);
      const size = Number.parseFloat(style.fontSize);
      const isLarge = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
      if (ratio < (isLarge ? limits.large : limits.normal)) {
        const text = element.textContent?.trim().slice(0, 40);
        weak.push(`${element.className}: "${text}" ${ratio.toFixed(2)}`);
      }
    }
    return weak;
  }, CONTRAST);
}

for (const theme of THEMES) {
  test(`AC39 a list with typed values looks like a select, ${theme}`, async ({
    page,
  }) => {
    await openIn(page, theme);
    await page.getByTestId('convert-examples').selectOption('SIGMET');
    await page.getByRole('button', { name: 'Form', exact: true }).click();
    await expect(page.getByTestId('report-form')).toBeVisible();
    const looks = await page.evaluate(() => {
      const look = (selector: string) => {
        const element = document.querySelector<HTMLElement>(selector) as HTMLElement;
        element.focus();
        const style = getComputedStyle(element);
        const { outline, boxShadow, borderColor, borderWidth, borderRadius } = style;
        const { backgroundImage, backgroundPosition, backgroundColor, color } = style;
        const { fontSize, fontWeight, fontFamily } = style;
        const { height } = element.getBoundingClientRect();
        return {
          fontFamily,
          rest: {
            ...{ height, outline, boxShadow, borderColor, borderWidth, borderRadius },
            ...{ backgroundImage, backgroundPosition, backgroundColor, color },
            ...{ fontSize, fontWeight },
          },
        };
      };
      return {
        select: look('select[aria-label="Report type"]'),
        list: look('[role="combobox"]:not(select)'),
        field: look('input.tf-input'),
      };
    });
    expect(looks.list.rest).toEqual(looks.select.rest);
    expect(looks.list.rest.backgroundImage).toContain('gradient');
    // A code of the report has the letters of the other fields of the report.
    expect(looks.list.fontFamily).toBe(looks.field.fontFamily);
  });

  test(`AC36 all text can be read, ${theme}`, async ({ page }) => {
    await openIn(page, theme);
    await page.getByTestId('tac-editor').fill(`${GOOD}\n${BAD}`);
    await page.getByRole('button', { name: 'Form', exact: true }).click();
    const tabs = page.getByRole('group', { name: 'Reports', exact: true });
    await expect(tabs).toContainText('1 to fix', { timeout: 20_000 });
    await page.getByTestId('convert-button').click();
    await expect(page.getByTestId('convert-review-results')).toBeVisible({
      timeout: 30_000,
    });
    expect(await weakTexts(page)).toEqual([]);
    await page.getByRole('button', { name: 'Guided', exact: true }).click();
    await expect(page.getByTestId('guided-form')).toBeVisible();
    expect(await weakTexts(page)).toEqual([]);
    await page
      .getByRole('button', { name: 'See breakdown, TTPP', exact: true })
      .click();
    await expect(page.getByTestId('breakdown-page')).toBeVisible();
    expect(await weakTexts(page)).toEqual([]);
  });
}
