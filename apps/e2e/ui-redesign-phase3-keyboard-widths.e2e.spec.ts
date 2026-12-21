/**
 * UI redesign phase 3 — keyboard-only pass and reference widths for every
 * phase 3 page.
 *
 * Keyboard: Tab reaches every enabled control in the page content, each
 * focused control shows a focus ring (an outline or a ring shadow, not
 * none), Enter and Space open and close accordions, and Space turns a
 * switch. Widths: at 390, 820, 1280, 1440 and 1920 px no page scrolls
 * sideways (scrollWidth <= innerWidth).
 *
 * [Corpus: fr FR-098 FR-099 FR-100 FR-101 FR-103 FR-104]
 * [Corpus: tech-spec TR-U03 TR-U05] [Corpus: ui-style §Page frame] [Corpus: tests TC-UIR3-009]
 */
import { test, type Page } from '@playwright/test';

import {
  REFERENCE_WIDTHS,
  SLOW_MACHINE,
  expect,
  expectNoHorizontalScroll,
  fakePrivacyApi,
  openPage,
  sectionHead,
  seedDisplay,
} from './ui-redesign-phase3-helpers';

test.use(SLOW_MACHINE);
test.describe.configure({ timeout: 120_000 });

const PAGES = [
  {
    name: 'rules',
    path: '/rule-catalogs',
    marker: 'lint-validation-catalog-page',
    accordion: 'rules-group-error',
  },
  {
    name: 'codes',
    path: '/code-names',
    marker: 'code-name-dictionary-page',
    accordion: 'codes-group-af',
  },
  {
    name: 'help',
    path: '/help',
    marker: 'help-page',
    accordion: 'help-section-quick-path',
  },
  {
    name: 'preferences',
    path: '/preferences',
    marker: 'preferences-page',
    accordion: 'prefs-section-t',
  },
  {
    name: 'profile',
    path: '/profile',
    marker: 'profile-page',
    accordion: 'profile-data',
  },
  { name: 'privacy', path: '/privacy', marker: 'privacy-page', accordion: null },
  { name: 'login', path: '/login', marker: 'login-view', accordion: null },
  { name: 'register', path: '/register', marker: 'register-view', accordion: null },
  { name: 'reset', path: '/reset-password', marker: 'reset-view', accordion: null },
] as const;

/** Wait until a page's data has arrived (lists are filled after a fetch). */
async function settle(page: Page, name: string): Promise<void> {
  if (name === 'codes') {
    await expect(page.getByTestId('code-name-dictionary-count')).toHaveText(
      /code names$/,
      { timeout: 30_000 },
    );
  }
  if (name === 'rules') {
    await expect(page.getByText('Loading rules…')).toHaveCount(0, { timeout: 30_000 });
  }
}

interface TabResult {
  missed: string[];
  noRing: string[];
  reached: number;
  candidates: number;
}

/**
 * Tab through the page and report controls in `main` that focus never
 * reached and focused controls without a visible focus ring.
 */
async function tabThrough(page: Page, marker: string): Promise<TabResult> {
  const candidates = await page.evaluate((testId) => {
    const root = document.querySelector(`[data-testid="${testId}"]`) as HTMLElement;
    const selector =
      'a[href], button, input, select, textarea, [role="switch"], [role="radio"], [tabindex]:not([tabindex="-1"])';
    const list: string[] = [];
    let index = 0;
    const radioNames = new Set<string>();
    for (const element of Array.from(root.querySelectorAll<HTMLElement>(selector))) {
      const disabled =
        (element as HTMLButtonElement).disabled ||
        element.getAttribute('aria-disabled') === 'true';
      const hidden = !element.checkVisibility({
        checkOpacity: false,
        checkVisibilityCSS: true,
      });
      const box = element.getBoundingClientRect();
      // A Radix radio or toggle group root hands focus to its current item.
      const rovingRoot = element.matches('div[role="radiogroup"], div[role="group"]');
      if (
        disabled ||
        hidden ||
        rovingRoot ||
        element.tabIndex < 0 ||
        (box.width === 0 && box.height === 0)
      ) {
        continue;
      }
      // A native radio group is one Tab stop.
      if (element instanceof HTMLInputElement && element.type === 'radio') {
        if (radioNames.has(element.name)) {
          continue;
        }
        radioNames.add(element.name);
        element.dataset.kbGroup = element.name;
      }
      element.dataset.kb = String(index);
      list.push(
        `${element.tagName.toLowerCase()}${element.dataset.testid ? `#${element.dataset.testid}` : ''} "${(element.getAttribute('aria-label') ?? element.textContent ?? '').trim().slice(0, 40)}"`,
      );
      index += 1;
    }
    return list;
  }, marker);

  const reached = new Set<number>();
  const noRing: string[] = [];
  await page.locator('body').evaluate((body) => {
    (document.activeElement as HTMLElement | null)?.blur();
    body.focus();
  });
  for (let step = 0; step < 220 && reached.size < candidates.length; step += 1) {
    await page.keyboard.press('Tab');
    const focused = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement | null;
      if (!element) {
        return null;
      }
      let kb = element.dataset.kb;
      if (
        kb === undefined &&
        element instanceof HTMLInputElement &&
        element.type === 'radio'
      ) {
        kb = (
          document.querySelector(
            `[data-kb-group="${element.name}"]`,
          ) as HTMLElement | null
        )?.dataset.kb;
      }
      const style = getComputedStyle(element);
      const outline =
        style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0;
      const shadow = style.boxShadow !== 'none' && style.boxShadow !== '';
      return {
        kb: kb ?? null,
        ring: outline || shadow,
        label: `${element.tagName.toLowerCase()}${element.dataset.testid ? `#${element.dataset.testid}` : ''} "${(element.getAttribute('aria-label') ?? element.textContent ?? '').trim().slice(0, 40)}"`,
      };
    });
    if (focused?.kb != null) {
      const index = Number(focused.kb);
      if (!reached.has(index) && !focused.ring) {
        noRing.push(focused.label);
      }
      reached.add(index);
    }
  }
  return {
    missed: candidates.filter((_, index) => !reached.has(index)),
    noRing,
    reached: reached.size,
    candidates: candidates.length,
  };
}

test.describe('UI redesign phase 3 keyboard-only pass', () => {
  test.beforeEach(async ({ page }) => {
    await seedDisplay(page, 'light');
    await fakePrivacyApi(page);
    await page.setViewportSize({ width: 1440, height: 1000 });
  });

  for (const target of PAGES) {
    test(`TC-UIR3-KB-001 ${target.name}: Tab reaches every control with a focus ring`, async ({
      page,
    }) => {
      await openPage(page, target.path, target.marker);
      await settle(page, target.name);
      const result = await tabThrough(page, target.marker);
      test.info().annotations.push({
        type: 'tab-stops',
        description: `${result.reached}/${result.candidates}`,
      });
      expect(result.candidates).toBeGreaterThan(0);
      expect(result.missed, `controls Tab never reached on ${target.name}`).toEqual([]);
      expect(
        result.noRing,
        `focused controls without a focus ring on ${target.name}`,
      ).toEqual([]);
    });
  }

  for (const target of PAGES.filter((item) => item.accordion !== null)) {
    test(`TC-UIR3-KB-002 ${target.name}: Enter and Space open and close an accordion`, async ({
      page,
    }) => {
      await openPage(page, target.path, target.marker);
      await settle(page, target.name);
      const section = page.getByTestId(target.accordion!);
      const head = sectionHead(section);
      await head.focus();
      await expect(section).toHaveAttribute('data-open', 'false');
      await page.keyboard.press('Enter');
      await expect(section).toHaveAttribute('data-open', 'true');
      await expect(head).toHaveAttribute('aria-expanded', 'true');
      await expect(head).toBeFocused();
      await page.keyboard.press('Space');
      await expect(section).toHaveAttribute('data-open', 'false');
      await expect(head).toHaveAttribute('aria-expanded', 'false');
    });
  }

  test('TC-UIR3-KB-003 Space turns the Privacy and Beta switches', async ({ page }) => {
    await openPage(page, '/privacy', 'privacy-page');
    const usage = page.getByRole('switch', { name: 'Usage analytics', exact: true });
    await usage.focus();
    await expect(usage).toHaveAttribute('aria-checked', 'false');
    await page.keyboard.press('Space');
    await expect(usage).toHaveAttribute('aria-checked', 'true');
    await page.keyboard.press('Space');
    await expect(usage).toHaveAttribute('aria-checked', 'false');

    await openPage(page, '/preferences', 'preferences-page');
    const betaHead = page
      .getByTestId('prefs-section-b')
      .locator('button[aria-expanded]');
    await betaHead.focus();
    await page.keyboard.press('Enter');
    const beta = page.getByTestId('pref-show-beta');
    await beta.focus();
    await page.keyboard.press('Space');
    await expect(beta).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('prefs-dirty')).toHaveText('Unsaved changes');
    // Save by keyboard.
    await page.getByTestId('prefs-save').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('shell-nav-visuals')).toBeVisible();
  });

  // Confirm dialogs take focus (ui/button.tsx forwards refs). [Corpus: tech-spec TR-U03]
  test('TC-UIR3-KB-004 the Privacy delete dialog takes focus, keeps it inside, and Escape closes it', async ({
    page,
  }) => {
    await openPage(page, '/privacy', 'privacy-page');
    const open = page.getByTestId('privacy-delete');
    await open.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByTestId('privacy-delete-dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('role', 'alertdialog');
    const inside = () =>
      dialog.evaluate((node) => node.contains(document.activeElement));
    // Focus moves into the dialog when it opens.
    await expect.poll(inside).toBe(true);
    await expect(open).not.toBeFocused();
    // More presses than the dialog has controls, both ways: focus wraps.
    for (const key of [
      'Tab',
      'Tab',
      'Tab',
      'Tab',
      'Shift+Tab',
      'Shift+Tab',
      'Shift+Tab',
    ]) {
      await page.keyboard.press(key);
      expect(await inside(), `focus inside after ${key}`).toBe(true);
    }
    await page.keyboard.press('Escape');
    // Opposite state: the dialog was visible before Escape.
    await expect(dialog).toHaveCount(0);
  });

  // Regression: ConfirmDialog has no Radix trigger, so it remembers and
  // restores the element that had focus.
  test('TC-UIR3-KB-005 closing the Privacy delete dialog returns focus to Delete', async ({
    page,
  }) => {
    await openPage(page, '/privacy', 'privacy-page');
    const open = page.getByTestId('privacy-delete');
    await open.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByTestId('privacy-delete-dialog');
    await expect(dialog).toBeVisible();
    // Escape only reaches the dialog once focus has moved into it.
    await expect(dialog.locator(':focus')).toHaveCount(1);
    await page.keyboard.press('Escape');
    // Opposite state: the dialog was visible before Escape.
    await expect(dialog).toHaveCount(0);
    await expect(open).toBeFocused();
  });
});

test.describe('UI redesign phase 3 reference widths', () => {
  for (const width of REFERENCE_WIDTHS) {
    test(`TC-UIR3-WIDTH-001 ${width}px: no page scrolls sideways`, async ({ page }) => {
      await seedDisplay(page, 'light');
      await fakePrivacyApi(page);
      await page.setViewportSize({ width, height: 900 });
      for (const target of PAGES) {
        await openPage(page, target.path, target.marker);
        await settle(page, target.name);
        await expectNoHorizontalScroll(page, `${target.name} ${width}px closed`);
        if (target.accordion) {
          const section = page.getByTestId(target.accordion);
          await sectionHead(section).click();
          await expect(section).toHaveAttribute('data-open', 'true');
          await expectNoHorizontalScroll(page, `${target.name} ${width}px open`);
        }
      }
    });
  }
});
