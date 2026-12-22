/**
 * UI redesign — design lock.
 *
 * Holds the running app to the Design canvas. Each colour role of each theme
 * and each colour-vision mode must match `fixtures/design/colour-modes.json`,
 * a copy of the canvas file. The test also checks the type, the corner radius
 * and the Convert action strip from the design system README.
 *
 * If a test here fails, change the design first, copy the file again, and only
 * then change `theme.css`.
 *
 * [Corpus: ui-style] [Corpus: product §F7] [Corpus: tests TC-UIR-DESIGN-LOCK]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect, test, type Page } from '@playwright/test';

import { openPublicConverter } from './playwright-e2e-helpers';

const HERE = path.dirname(fileURLToPath(import.meta.url));

type RoleGroups = Record<string, Record<string, string>>;

interface ColourModes {
  modes: Record<string, RoleGroups>;
  themes: Record<string, RoleGroups>;
}

const DESIGN = JSON.parse(
  fs.readFileSync(path.join(HERE, 'fixtures/design/colour-modes.json'), 'utf8'),
) as ColourModes;

const GROUP_ROLES: Record<string, Record<string, string>> = {
  ground: {
    background: '--background',
    card: '--card',
    'muted surface': '--muted',
    border: '--border',
    rule: '--rule',
    text: '--foreground',
    'secondary text': '--text-secondary',
    'muted text': '--muted-foreground',
  },
  action: {
    action: '--primary',
    'action hover': '--primary-hover',
    link: '--link',
    selected: '--selected',
  },
  labels: { 'Beta fill': '--beta-fill', 'Beta text': '--beta-text' },
  map: {
    'on target': '--map-on-target',
    'below target': '--map-below-target',
    'no data': '--map-no-data',
    sea: '--map-sea',
    land: '--map-land',
    'region chip': '--map-region-chip',
  },
  extra: {
    'on solid': '--on-solid',
    disabled: '--disabled',
    overlay: '--overlay',
    focus: '--focus',
  },
};

const STATUS_GROUPS = ['success', 'warning', 'error', 'info'];

/** The CSS custom property for one design role. */
function cssVarFor(group: string, role: string): string {
  if (group === 'series') {
    return `--chart-${role.replace('series ', '')}`;
  }
  if (STATUS_GROUPS.includes(group)) {
    return role === 'text on card' ? `--${group}-text-on-card` : `--${group}-${role}`;
  }
  const name = GROUP_ROLES[group]?.[role];
  if (!name) {
    throw new Error(`No CSS variable is mapped for "${group} / ${role}".`);
  }
  return name;
}

/** Flatten design groups to [label, css var, expected colour] rows. */
function rowsOf(groups: RoleGroups): [string, string, string][] {
  return Object.entries(groups).flatMap(([group, roles]) =>
    Object.entries(roles).map(([role, value]): [string, string, string] => [
      `${group} / ${role}`,
      cssVarFor(group, role),
      value,
    ]),
  );
}

/**
 * Resolve each variable and each expected colour through the browser, so
 * `#0066cc`, `rgb(0 102 204)` and `rgba(0,102,204,1)` compare equal.
 */
async function mismatches(
  page: Page,
  rows: [string, string, string][],
): Promise<string[]> {
  return page.evaluate((items) => {
    const probe = document.createElement('div');
    document.body.append(probe);
    const resolve = (value: string): string => {
      probe.style.color = '';
      probe.style.color = value;
      return getComputedStyle(probe).color;
    };
    const out: string[] = [];
    for (const [label, name, expected] of items) {
      const actual = resolve(`var(${name})`);
      const want = resolve(expected);
      if (actual !== want) {
        out.push(`${label} (${name}): ${actual}, design ${want}`);
      }
    }
    probe.remove();
    return out;
  }, rows);
}

/** Set the page theme and colour-vision mode the way Preferences does. */
async function applyLook(page: Page, theme: string, cv: string): Promise<void> {
  await page.evaluate(
    ([t, c]) => {
      document.documentElement.dataset.theme = t;
      document.documentElement.dataset.cv = c;
    },
    [theme, cv],
  );
}

test.describe('TC-UIR-DESIGN-LOCK colour roles match the Design canvas', () => {
  test.beforeEach(async ({ page }) => {
    await openPublicConverter(page);
  });

  for (const [theme, groups] of Object.entries(DESIGN.themes)) {
    test(`theme ${theme}`, async ({ page }) => {
      await applyLook(page, theme, 'std');
      expect(await mismatches(page, rowsOf(groups))).toEqual([]);
    });
  }

  for (const [mode, groups] of Object.entries(DESIGN.modes)) {
    test(`light theme, colour vision ${mode}`, async ({ page }) => {
      await applyLook(page, 'light', mode);
      expect(await mismatches(page, rowsOf(groups))).toEqual([]);
    });
  }

  test('every design theme and mode is covered', () => {
    expect(Object.keys(DESIGN.themes).sort()).toEqual(['dark', 'hc', 'hcd', 'light']);
    expect(Object.keys(DESIGN.modes).sort()).toEqual(['by', 'mono', 'rg', 'std']);
  });
});

test.describe('TC-UIR-DESIGN-LOCK type, corners and the Convert strip', () => {
  test('Inter at a 14px root, JetBrains Mono for reports, 2px corners', async ({
    page,
  }) => {
    await openPublicConverter(page);
    const look = await page.evaluate(() => {
      const root = getComputedStyle(document.documentElement);
      const editor = document.querySelector('[data-testid="tac-editor"]');
      return {
        rootSize: root.fontSize,
        body: getComputedStyle(document.body).fontFamily,
        editor: editor ? getComputedStyle(editor).fontFamily : '',
        radius: root.getPropertyValue('--radius').trim(),
      };
    });
    expect(look.rootSize).toBe('14px');
    expect(look.body.split(',')[0]?.replaceAll(/["']/g, '').trim()).toBe('Inter');
    expect(look.editor.split(',')[0]?.replaceAll(/["']/g, '').trim()).toBe(
      'JetBrains Mono',
    );
    expect(look.radius).toBe('2px');
  });

  for (const width of [1440, 820, 390, 320]) {
    test(`${width}px: New TAC | Convert | Download latest in equal columns`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await openPublicConverter(page);
      const buttons = page.locator('.wp-in-actions > .wp-btn');
      await expect(buttons).toHaveCount(3);
      const labels = (await buttons.allInnerTexts()).map((text) =>
        text.replaceAll(/\s+/g, ' ').trim().toLowerCase(),
      );
      expect(labels).toEqual(['new tac', 'convert', 'download latest']);
      const boxes = await buttons.evaluateAll((items) =>
        items.map((item) => {
          const box = item.getBoundingClientRect();
          return { x: box.x, y: box.y, width: box.width };
        }),
      );
      const widths = boxes.map((box) => box.width);
      expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1);
      // One row, left to right.
      expect(new Set(boxes.map((box) => Math.round(box.y))).size).toBe(1);
      expect(boxes[0]!.x).toBeLessThan(boxes[1]!.x);
      expect(boxes[1]!.x).toBeLessThan(boxes[2]!.x);
    });
  }
});
