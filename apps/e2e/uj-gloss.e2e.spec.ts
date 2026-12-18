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

  // Phase 3 dropped the glossary hover switch from Preferences (FR-099 lists
  // no such control) while ui-style §Preferences still names it, and the
  // hover preference is still read by GlossaryScope: no way to opt out now.
  test.fixme('validation mode: prefs opt-out control is reachable from converter', async ({
    page,
  }) => {
    await openPublicConverter(page);
    await dismissPrivacyNoticeIfPresent(page);
    await openPreferencesFromShell(page);
    await expect(page.getByTestId('preferences-page')).toBeVisible();
    await expect(page.getByTestId('glossary-hover-enabled')).toBeVisible();
    await expect(page.getByTestId('glossary-hover-enabled')).toBeChecked();
  });
});
