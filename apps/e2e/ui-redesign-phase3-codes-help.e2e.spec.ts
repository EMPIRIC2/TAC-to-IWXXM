/**
 * UI redesign phase 3 — Code names and Help.
 *
 * Code names: search, product chips, the four letter groups (one open at a
 * time), the status line, the empty text, and the Glossary link.
 * Help: each section opens and only one is open at a time, its links go to
 * the right pages, and the feedback dialog opens.
 *
 * [Corpus: fr FR-104 FR-101 FR-084] [Corpus: ui-style §Code names §Help]
 * [Corpus: tests TC-UIR3-009]
 */
import { test, type Page } from '@playwright/test';

import {
  SLOW_MACHINE,
  expect,
  openPage,
  openSection,
  seedDisplay,
} from './ui-redesign-phase3-helpers';

test.use(SLOW_MACHINE);
test.describe.configure({ timeout: 90_000 });

const GROUPS = ['af', 'gm', 'ns', 'tz'] as const;

async function openCodes(page: Page): Promise<number> {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openPage(page, '/code-names', 'code-name-dictionary-page');
  const status = page.getByTestId('code-name-dictionary-count');
  await expect(status).toHaveText(/^\d+ code names$/, { timeout: 30_000 });
  return Number((await status.innerText()).split(' ')[0]);
}

/** Codes in an open group. */
async function rowsIn(page: Page, group: string): Promise<string[]> {
  return page
    .getByTestId(`codes-group-${group}`)
    .locator('[data-testid^="code-name-row-"]')
    .evaluateAll((nodes) =>
      nodes.map((node) =>
        (node as HTMLElement).dataset.testid!.replace('code-name-row-', ''),
      ),
    );
}

test.describe('UI redesign phase 3 Code names', () => {
  test.beforeEach(async ({ page }) => {
    await seedDisplay(page, 'light');
  });

  test('TC-UIR3-CODES-001 groups open one at a time with A to Z rows', async ({
    page,
  }) => {
    const total = await openCodes(page);
    expect(total).toBeGreaterThan(20);
    for (const group of GROUPS) {
      await expect(page.getByTestId(`codes-group-${group}`)).toHaveAttribute(
        'data-open',
        'false',
      );
    }
    await openSection(page, 'codes-group-af');
    await expect(page.getByTestId('code-name-dictionary-count')).toHaveText(
      `${total} code names · showing A to F`,
    );
    const af = await rowsIn(page, 'af');
    expect(af.length).toBeGreaterThan(0);
    expect(af.every((code) => /^[A-F]/.test(code))).toBe(true);
    expect(af).toEqual([...af].sort((a, b) => a.localeCompare(b)));
    await expect(page.getByTestId('code-name-row-CB')).toContainText('cumulonimbus');

    await openSection(page, 'codes-group-tz');
    await expect(page.getByTestId('codes-group-af')).toHaveAttribute(
      'data-open',
      'false',
    );
    expect((await rowsIn(page, 'tz')).every((code) => /^[T-Z]/.test(code))).toBe(true);
    await page.getByTestId('codes-group-tz').locator('button[aria-expanded]').click();
    await expect(page.getByTestId('code-name-dictionary-count')).toHaveText(
      `${total} code names`,
    );
  });

  test('TC-UIR3-CODES-002 search by code and by meaning; empty text', async ({
    page,
  }) => {
    const total = await openCodes(page);
    const search = page.getByTestId('code-name-dictionary-search');
    await search.fill('cumulonimbus');
    await expect(page.getByTestId('code-name-dictionary-count')).toHaveText(
      /^\d+ of \d+ code names$/,
    );
    await openSection(page, 'codes-group-af');
    expect(await rowsIn(page, 'af')).toContain('CB');

    await search.fill('zzqq-no-such-code');
    await expect(page.getByTestId('code-name-dictionary-count')).toHaveText(
      `0 of ${total} code names · showing A to F`,
    );
    await expect(page.getByTestId('codes-group-af')).toContainText(
      'No codes in this range match your search.',
    );
    await expect(page.getByTestId('codes-group-gm')).toContainText('0 codes');

    await search.fill('');
    await expect(page.getByTestId('code-name-dictionary-count')).toContainText(
      `${total} code names`,
    );
  });

  test('TC-UIR3-CODES-003 product chips filter and say which is on', async ({
    page,
  }) => {
    const total = await openCodes(page);
    const chips = page.getByRole('group', { name: 'Product', exact: true });
    await expect(
      chips.getByRole('button', { name: 'All', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    const swxa = chips.getByRole('button', { name: 'SWXA', exact: true });
    await swxa.click();
    await expect(swxa).toHaveAttribute('aria-pressed', 'true');
    await expect(
      chips.getByRole('button', { name: 'All', exact: true }),
    ).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByTestId('code-name-dictionary-count')).toHaveText(
      /^\d+ codes? used in SWXA$/,
    );
    const shown = Number(
      (await page.getByTestId('code-name-dictionary-count').innerText()).split(' ')[0],
    );
    expect(shown).toBeLessThan(total);

    // Every row shown lists SWXA; a group with none says so.
    let emptySeen = false;
    for (const group of GROUPS) {
      await openSection(page, `codes-group-${group}`);
      const rows = await rowsIn(page, group);
      for (const code of rows) {
        await expect(page.getByTestId(`code-name-row-${code}`)).toContainText('SWXA');
      }
      if (rows.length === 0) {
        await expect(page.getByTestId(`codes-group-${group}`)).toContainText(
          'No codes in this range are used in SWXA.',
        );
        emptySeen = true;
      }
    }
    test
      .info()
      .annotations.push({ type: 'empty-group-seen', description: String(emptySeen) });

    await chips.getByRole('button', { name: 'All', exact: true }).click();
    await expect(page.getByTestId('code-name-dictionary-count')).toContainText(
      `${total} code names`,
    );
  });

  test('TC-UIR3-CODES-004 the Glossary link opens the Glossary page', async ({
    page,
  }) => {
    await openCodes(page);
    await page.getByTestId('codes-glossary-link').click();
    await expect(page).toHaveURL(/\/glossary$/);
    await expect(page.getByTestId('annex3-glossary-page')).toBeVisible();
  });
});

const HELP_SECTIONS = [
  'quick-path',
  'paste-tac',
  'product-pick',
  'notes',
  'sending',
  'beta',
] as const;

test.describe('UI redesign phase 3 Help', () => {
  test.beforeEach(async ({ page }) => {
    await seedDisplay(page, 'light');
    await page.setViewportSize({ width: 1440, height: 1000 });
    await openPage(page, '/help', 'help-page');
  });

  test('TC-UIR3-HELP-001 each section opens and only one is open at a time', async ({
    page,
  }) => {
    for (const id of HELP_SECTIONS) {
      await expect(page.getByTestId(`help-section-${id}`)).toHaveAttribute(
        'data-open',
        'false',
      );
    }
    for (const id of HELP_SECTIONS) {
      await openSection(page, `help-section-${id}`);
      await expect(
        page.getByTestId(`help-section-${id}`).locator('.pg-hbody'),
      ).toBeVisible();
      const open = await page
        .locator('[data-testid^="help-section-"][data-open="true"]')
        .count();
      expect(open, `only ${id} is open`).toBe(1);
    }
    await page
      .getByTestId('help-section-beta')
      .locator('button[aria-expanded]')
      .click();
    // Opposite state: the loop above counted one open section each time.
    await expect(
      page.locator('[data-testid^="help-section-"][data-open="true"]'),
    ).toHaveCount(0);
    await expect(page.getByTestId('help-video-slot')).toBeVisible();
  });

  const LINKS = [
    { section: 'quick-path', name: 'Convert', url: /\/$/, marker: 'convert-shell' },
    {
      section: 'notes',
      name: 'Rule catalogs',
      url: /\/rule-catalogs$/,
      marker: 'lint-validation-catalog-page',
    },
    {
      section: 'beta',
      name: 'Preferences',
      url: /\/preferences$/,
      marker: 'preferences-page',
    },
  ] as const;

  for (const link of LINKS) {
    test(`TC-UIR3-HELP-002 ${link.section} links to ${link.name}`, async ({ page }) => {
      await openSection(page, `help-section-${link.section}`);
      await page
        .getByTestId(`help-section-${link.section}`)
        .getByRole('link', { name: link.name, exact: true })
        .click();
      await expect(page).toHaveURL(link.url);
      await expect(page.getByTestId(link.marker)).toBeVisible();
    });
  }

  test('TC-UIR3-HELP-003 side links: Code names, Rule catalogs, Glossary', async ({
    page,
  }) => {
    const side = page.locator('.pg-side');
    await side.getByRole('link', { name: 'Code names', exact: true }).click();
    await expect(page.getByTestId('code-name-dictionary-page')).toBeVisible();
    await page.goBack();
    await expect(page.getByTestId('help-page')).toBeVisible();
    await page
      .locator('.pg-side')
      .getByRole('link', { name: 'Rule catalogs', exact: true })
      .click();
    await expect(page.getByTestId('lint-validation-catalog-page')).toBeVisible();
    await page.goBack();
    await page.getByTestId('help-glossary-link').click();
    await expect(page).toHaveURL(/\/glossary$/);
    await expect(page.getByTestId('annex3-glossary-page')).toBeVisible();
  });

  test('TC-UIR3-HELP-004 the feedback link opens the feedback dialog', async ({
    page,
  }) => {
    // Opposite state: the link opens the dialog (checked next).
    await expect(page.getByTestId('feedback-dialog')).toHaveCount(0);
    await page.getByTestId('help-feedback-link').click();
    await expect(page.getByTestId('feedback-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    // Opposite state: the dialog was visible before Escape.
    await expect(page.getByTestId('feedback-dialog')).toHaveCount(0);
  });
});
