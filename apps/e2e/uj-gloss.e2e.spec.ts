/**
 * F38 Glossary — shell page, prefs opt-out, validation copy (UJ-GLOSS).
 *
 * Asserts structure via testids; avoids locking STE paraphrase wording.
 */
import { expect, test } from '@playwright/test';
import {
  dismissPrivacyNoticeIfPresent,
  openPreferencesFromShell,
  openPublicConverter,
} from './playwright-e2e-helpers';

test.describe('Glossary shell page (F38 / UJ-GLOSS)', () => {
  test('success: Glossary page shows beta, citation, and seeded entry', async ({
    page,
  }) => {
    await openPublicConverter(page);
    await dismissPrivacyNoticeIfPresent(page);
    // Glossary is not in the side menu; its URL stays live. [Corpus: fr FR-084]
    await page.goto('/glossary', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('annex3-glossary-page')).toBeVisible();
    await expect(page.getByTestId('glossary-beta-badge')).toBeVisible();
    await expect(page.getByTestId('glossary-citation')).toBeVisible();
    await expect(page.getByTestId('glossary-entry-sigmet')).toBeVisible();
    await expect(page.getByTestId('glossary-limited-meaning')).toBeVisible();
  });

  test('failure: search with no match leaves entry list empty of SIGMET', async ({
    page,
  }) => {
    await openPublicConverter(page);
    await dismissPrivacyNoticeIfPresent(page);
    // Glossary is not in the side menu; its URL stays live. [Corpus: fr FR-084]
    await page.goto('/glossary', { waitUntil: 'domcontentloaded' });
    // Opposite state: SIGMET entry is visible before a no-match search.
    await expect(page.getByTestId('glossary-entry-sigmet')).toBeVisible();
    await page.getByTestId('glossary-search').fill('zzzz-no-match-xyz');
    await expect(page.getByTestId('glossary-entry-sigmet')).toHaveCount(0);
    await expect(page.getByTestId('glossary-entry-list')).toBeVisible();
  });

  // Glossary tips: Preferences › Accessibility checkbox, applied on Save.
  // [Corpus: fr FR-099] [Corpus: ui-style §Preferences]
  test('validation mode: prefs opt-out control is reachable from converter', async ({
    page,
  }) => {
    await openPublicConverter(page);
    await dismissPrivacyNoticeIfPresent(page);
    await openPreferencesFromShell(page);
    await expect(page.getByTestId('preferences-page')).toBeVisible();
    // Accessibility is the section that opens first.
    const tips = page.getByTestId('pref-glossary-tips');
    await expect(tips).toBeVisible();
    await expect(tips).toBeChecked();
    const stored = () =>
      page.evaluate(() => {
        const raw = localStorage.getItem('metar_converter_preferences');
        return raw
          ? (JSON.parse(raw) as { glossaryHoverEnabled?: boolean }).glossaryHoverEnabled
          : undefined;
      });
    await tips.uncheck();
    await expect(page.getByTestId('prefs-dirty')).toHaveText('Unsaved changes');
    // Opposite state: nothing is written before Save.
    expect(await stored()).not.toBe(false);
    await page.getByTestId('prefs-save').click();
    await expect(page.getByTestId('prefs-dirty')).toHaveText('No unsaved changes');
    expect(await stored()).toBe(false);
  });
});
