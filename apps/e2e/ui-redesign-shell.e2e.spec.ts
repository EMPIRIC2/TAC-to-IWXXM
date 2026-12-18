/**
 * UI redesign phase 1 — app shell at the five reference widths, with the
 * themes and colour-vision modes.
 *
 * Proves in a real browser that the side menu shows labels and the tools
 * block from 1101px, is an icon rail from 641 to 1100px, and is a top bar
 * with a menu button at 640px and below; that the Dark theme switch and the
 * Preferences controls set `data-theme` and `data-cv` on the page; and that
 * Beta pages join the menu when "Show Beta features" is on.
 *
 * Set UI_REDESIGN_SHOTS_DIR to save a screenshot of Convert, History and
 * Preferences at each width in light and dark, plus high contrast and the
 * three other colour-vision modes.
 *
 * [Corpus: fr FR-082 FR-083] [Corpus: tech-spec TR-U01 TR-U04]
 * [Corpus: ui-style §Side menu] [Corpus: tests TC-UIR-004]
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { dismissPrivacyNoticeIfPresent } from './playwright-e2e-helpers';

const REFERENCE_WIDTHS = [390, 820, 1280, 1440, 1920] as const;
const SHOTS_DIR = process.env.UI_REDESIGN_SHOTS_DIR ?? '';

const PAGES = [
  { name: 'convert', path: '/', marker: 'convert-shell' },
  { name: 'history', path: '/history', marker: 'export-sessions' },
  { name: 'preferences', path: '/preferences', marker: 'preferences-page' },
] as const;

/** Store the theme and display preferences before the app loads. */
async function seedDisplay(
  page: Page,
  theme: string,
  preferences: Record<string, unknown> = {},
): Promise<void> {
  await page.addInitScript(
    ([themeValue, stored]) => {
      // Seed once: a reload must keep what the operator changed.
      if (localStorage.getItem('theme') === null) {
        localStorage.setItem('theme', themeValue);
        localStorage.setItem('tac-to-iwxxm.display-preferences', stored);
      }
    },
    [theme, JSON.stringify(preferences)] as const,
  );
}

async function openPage(page: Page, target: (typeof PAGES)[number]): Promise<void> {
  await page.goto(target.path, { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId(target.marker)).toBeVisible({ timeout: 20_000 });
  // Convert stays mounted but hidden on other pages; its notice is not on screen there.
  if (target.name === 'convert') {
    await dismissPrivacyNoticeIfPresent(page);
  }
}

async function expectMenuInsideViewport(page: Page, width: number): Promise<void> {
  const box = await page.getByTestId('shell-side-nav').boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(width);
}

test.describe('UI redesign shell', () => {
  for (const width of [1280, 1440, 1920]) {
    test(`TC-UIR-004 ${width}px: menu shows labels and the tools block`, async ({
      page,
    }) => {
      await seedDisplay(page, 'light');
      await page.setViewportSize({ width, height: 900 });
      await openPage(page, PAGES[0]);

      const menuButton = page.getByTestId('shell-nav-menu-button');
      await expect(menuButton).toHaveAttribute('aria-expanded', 'true');
      await expect(page.getByTestId('sign-in-button')).toBeVisible();
      await expect(page.getByTestId('shell-nav-brand')).toBeVisible();
      await expect(page.getByTestId('shell-nav-converter')).toHaveAttribute(
        'aria-current',
        'page',
      );
      await expect(
        page.getByTestId('shell-nav-history').getByText('History'),
      ).toBeVisible();
      await expectMenuInsideViewport(page, width);

      // The menu button collapses the menu to the icon rail.
      await menuButton.click();
      await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
      // Opposite state: the tools block was visible before the click.
      await expect(page.getByTestId('sign-in-button')).toBeHidden();
    });
  }

  test('TC-UIR-004 820px: icon rail; the menu button opens the full menu', async ({
    page,
  }) => {
    await seedDisplay(page, 'light');
    await page.setViewportSize({ width: 820, height: 1000 });
    await openPage(page, PAGES[0]);

    const menuButton = page.getByTestId('shell-nav-menu-button');
    await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('shell-nav-history')).toBeVisible();
    await expect(
      page.getByTestId('shell-nav-history').getByText('History'),
    ).toBeHidden();
    await expect(page.getByTestId('sign-in-button')).toBeHidden();
    const rail = await page.getByTestId('shell-side-nav').boundingBox();
    expect(rail!.width).toBeLessThanOrEqual(70);

    await menuButton.click();
    await expect(menuButton).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('sign-in-button')).toBeVisible();
    await expect(
      page.getByTestId('shell-nav-history').getByText('History'),
    ).toBeVisible();
  });

  test('TC-UIR-004 390px: top bar; the menu button opens tools and pages', async ({
    page,
  }) => {
    await seedDisplay(page, 'light');
    await page.setViewportSize({ width: 390, height: 844 });
    await openPage(page, PAGES[0]);

    const menuButton = page.getByTestId('shell-nav-menu-button');
    await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('shell-nav-brand')).toBeVisible();
    await expect(page.getByTestId('shell-nav-history')).toBeHidden();
    await expectMenuInsideViewport(page, 390);

    await menuButton.click();
    await expect(menuButton).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('sign-in-button')).toBeVisible();

    await page.getByTestId('shell-nav-history').click();
    await expect(page).toHaveURL(/\/history$/);
    // Opposite state: the page list was open before the page changed.
    await expect(page.getByTestId('shell-nav-history')).toBeHidden();
  });

  test('TC-UIR-004 themes, colour vision, text size and Beta apply from Preferences', async ({
    page,
  }) => {
    await seedDisplay(page, 'light');
    await page.setViewportSize({ width: 1440, height: 900 });
    await openPage(page, PAGES[2]);
    const html = page.locator('html');
    await expect(html).toHaveAttribute('data-theme', 'light');
    await expect(html).toHaveAttribute('data-cv', 'std');

    // The Dark theme switch in the menu applies at once.
    await page.getByTestId('theme-toggle').click();
    await expect(html).toHaveAttribute('data-theme', 'dark');
    await page.getByTestId('theme-toggle').click();
    await expect(html).toHaveAttribute('data-theme', 'light');

    // Phase 3: Preferences changes apply on Save. [Corpus: fr FR-099]
    const save = async () => {
      await page.getByTestId('prefs-save').click();
      await expect(page.getByTestId('prefs-dirty')).toHaveText('No unsaved changes');
    };
    await page.getByTestId('prefs-section-a').locator('button[aria-expanded]').click();
    await page.getByTestId('pref-theme-hc').check();
    // Opposite state: not applied before Save.
    await expect(html).toHaveAttribute('data-theme', 'light');
    await save();
    await expect(html).toHaveAttribute('data-theme', 'hc');
    await page.getByTestId('theme-toggle').click();
    await expect(html).toHaveAttribute('data-theme', 'hcd');
    await page.getByTestId('pref-theme-light').check();
    await save();
    await expect(html).toHaveAttribute('data-theme', 'light');

    await page.getByTestId('prefs-section-x').locator('button[aria-expanded]').click();
    await page.getByTestId('pref-cv-mono').click();
    await page.getByTestId('pref-text-size-large').click();
    await save();
    await expect(html).toHaveAttribute('data-cv', 'mono');
    await expect(html).toHaveAttribute('data-text-size', 'large');
    expect(await html.evaluate((node) => getComputedStyle(node).fontSize)).toBe('16px');

    // Opposite state: Beta pages are out of the menu before the switch is on.
    await expect(page.getByTestId('shell-nav-visuals')).toHaveCount(0);
    await expect(page.getByTestId('shell-nav-beta-off')).toBeVisible();
    await page.getByTestId('prefs-section-b').locator('button[aria-expanded]').click();
    await page.getByTestId('pref-show-beta').click();
    await save();
    await expect(page.getByTestId('shell-nav-visuals')).toBeVisible();
    await expect(page.getByTestId('shell-nav-dissemination')).toBeVisible();
    await expect(page.getByTestId('shell-nav-beta-off')).toHaveCount(0);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(html).toHaveAttribute('data-cv', 'mono');
    await expect(page.getByTestId('shell-nav-visuals')).toBeVisible();
  });
});

test.describe('UI redesign shell screenshots', () => {
  test.skip(SHOTS_DIR === '', 'Set UI_REDESIGN_SHOTS_DIR to save the screenshots');

  async function shoot(page: Page, file: string): Promise<void> {
    mkdirSync(SHOTS_DIR, { recursive: true });
    await page.screenshot({ path: join(SHOTS_DIR, file), animations: 'disabled' });
  }

  for (const theme of ['light', 'dark']) {
    for (const width of REFERENCE_WIDTHS) {
      test(`TC-UIR-004 screenshots ${theme} ${width}px`, async ({ page }) => {
        await seedDisplay(page, theme);
        await page.setViewportSize({ width, height: 1000 });
        for (const target of PAGES) {
          await openPage(page, target);
          await shoot(page, `${target.name}-${width}-${theme}.png`);
        }
      });
    }
  }

  const VARIANTS = [
    { name: 'high-contrast', theme: 'hc', preferences: {} },
    { name: 'high-contrast-dark', theme: 'hcd', preferences: {} },
    { name: 'red-green-safe', theme: 'light', preferences: { colourVision: 'rg' } },
    { name: 'blue-yellow-safe', theme: 'light', preferences: { colourVision: 'by' } },
    { name: 'shades-only', theme: 'light', preferences: { colourVision: 'mono' } },
  ] as const;

  for (const variant of VARIANTS) {
    test(`TC-UIR-004 screenshots ${variant.name} 1440px`, async ({ page }) => {
      await seedDisplay(page, variant.theme, {
        ...variant.preferences,
        showBeta: true,
      });
      await page.setViewportSize({ width: 1440, height: 1000 });
      for (const target of PAGES) {
        await openPage(page, target);
        await shoot(page, `${target.name}-1440-${variant.name}.png`);
      }
    });
  }

  test('TC-UIR-004 screenshots of the open menus and Beta on', async ({ page }) => {
    await seedDisplay(page, 'light');
    await page.setViewportSize({ width: 390, height: 844 });
    await openPage(page, PAGES[0]);
    await page.getByTestId('shell-nav-menu-button').click();
    await expect(page.getByTestId('shell-nav-history')).toBeVisible();
    await shoot(page, 'menu-open-390-light.png');

    await page.setViewportSize({ width: 820, height: 1000 });
    await openPage(page, PAGES[1]);
    await page.getByTestId('shell-nav-menu-button').click();
    await expect(page.getByTestId('sign-in-button')).toBeVisible();
    await shoot(page, 'rail-expanded-820-light.png');

    await page.setViewportSize({ width: 1440, height: 1000 });
    await openPage(page, PAGES[2]);
    await page.getByTestId('prefs-section-b').locator('button[aria-expanded]').click();
    await page.getByTestId('pref-show-beta').click();
    await page.getByTestId('prefs-save').click();
    await expect(page.getByTestId('shell-nav-visuals')).toBeVisible();
    await page.getByTestId('pref-beta-adds').scrollIntoViewIfNeeded();
    await shoot(page, 'preferences-1440-beta-on.png');
  });
});
