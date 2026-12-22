/**
 * Theme persistence on the public converter (F21 — no Auth).
 */
import { expect, test } from '@playwright/test';
import { openPublicConverter } from './playwright-e2e-helpers';

test.describe('Workflow: Theme Behavior And Persistence', () => {
  test('theme toggle works in converter and persists across reload', async ({
    page,
  }) => {
    await openPublicConverter(page);

    // The Dark theme switch lives in the side menu tools block (UI redesign).
    const themeSwitch = page.getByRole('switch', { name: 'Dark theme', exact: true });
    await expect(themeSwitch).toBeVisible();

    const initialState = await themeSwitch.getAttribute('aria-checked');
    await themeSwitch.click();

    await expect
      .poll(async () => themeSwitch.getAttribute('aria-checked'))
      .not.toBe(initialState);

    const toggledState = await themeSwitch.getAttribute('aria-checked');

    await page.reload();
    await openPublicConverter(page);

    const afterReload = page.getByRole('switch', { name: 'Dark theme', exact: true });
    await expect(afterReload).toHaveAttribute('aria-checked', toggledState ?? '');
  });
});
