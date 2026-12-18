/**
 * Mobile workbench chrome — no horizontal overflow at ~375px.
 *
 * Regression for EV-staging-adv-ux-reprobe (shell chrome on a phone).
 * [Corpus: ui-style §Side menu]
 */

import { expect, test } from '@playwright/test';

test.describe('Workbench viewport chrome', () => {
  test('375px guest home does not horizontally overflow', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await page.waitForLoadState('domcontentloaded');
    // Seed local draft so guest loss banner appears (layout stress).
    const box = page.getByRole('textbox', {
      name: 'Enter METAR data manually',
      exact: true,
    });
    if (await box.isVisible().catch(() => false)) {
      await box.fill('METAR YUDO 221630Z 24004MPS 0600=');
      await page.waitForTimeout(500);
    }
    // 640px and below: the side menu is a top bar with the menu button.
    const menuButton = page.getByTestId('shell-nav-menu-button');
    await expect(menuButton).toBeVisible();
    await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
    // Opposite state: the page list is hidden until the menu button is pressed.
    await expect(page.getByTestId('shell-nav-converter')).toBeHidden();
    const overflowX = await page.evaluate(() => {
      const doc = document.documentElement;
      return Math.max(doc.scrollWidth, document.body.scrollWidth) - doc.clientWidth;
    });
    expect(overflowX).toBeLessThanOrEqual(1);
  });
});
