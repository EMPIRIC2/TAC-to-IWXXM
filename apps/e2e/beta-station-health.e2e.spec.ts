/**
 * Beta Station health page (`/station-health`) end to end against the real
 * local API: verdict and tiles, period and custom range, filters, search,
 * status, Columns views, sort, compare (up to four), `?station=`, CSV export,
 * audit report, Needs action, incidents and the incident log, expected
 * schedules, definitions, the API error state, API auth and body limits, and
 * keyboard sort.
 *
 * Exact values come from the seeded demo stations
 * (`apps/backend/scripts/seed_beta_pages_demo.py`): TTPP has TAF timeliness
 * 0 %. Every count the page shows is checked against the API overview fetched
 * in the same test. Tests that write (incidents, schedules) clean up through
 * the API.
 *
 * [Corpus: ui-style] [Corpus: api] [Corpus: fr FR-090..FR-097]
 * [Corpus: tech-spec TR-13..TR-16] [Corpus: product §F39] [Corpus: tests]
 */
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';

import {
  expect,
  test,
  type APIRequestContext,
  type Locator,
  type Page,
} from '@playwright/test';

import {
  betaApi,
  betaAuthAvailable,
  mintBetaToken,
  seedBetaDisplay,
  signInBeta,
} from './playwright-beta-auth';

/** Seeded station with TAF timeliness 0 %. */
const BAD = 'TTPP';

/** Overview fields the spec reads. */
interface Overview {
  window: string;
  stations: {
    icao: string;
    name: string;
    country: string;
    icao_region: string;
    wmo_region: string;
    cmo_member: boolean;
    wmo_met: boolean;
    reporting_met: boolean;
    quality_met: boolean;
    errors: number;
    has_schedule: boolean;
    metrics: Record<string, number | null>;
  }[];
  summary: {
    station_count: number;
    met_count: number;
    reporting_met_count: number;
    quality_met_count: number;
    error_total: number;
    error_station_count: number;
  };
}

/** Header texts each Columns view shows, from the design. */
const VIEW_HEADERS: Record<string, string[]> = {
  comp: ['Station', 'WMO standards', 'Lowest metric', 'Converter errors'],
  rep: [
    'Station',
    'METAR availability (%)',
    'METAR timeliness (%)',
    'TAF availability (%)',
    'TAF timeliness (%)',
  ],
  qual: [
    'Station',
    'TAC syntax valid (%)',
    'IWXXM XSD pass (%)',
    'IWXXM Schematron pass (%)',
  ],
  conv: [
    'Station',
    'Reports received',
    'Converted (%)',
    'Converter errors',
    'Warnings',
    'Most common issue',
  ],
  all: [
    'Station',
    'METAR availability (%)',
    'METAR timeliness (%)',
    'TAF availability (%)',
    'TAF timeliness (%)',
    'TAC syntax valid (%)',
    'IWXXM XSD pass (%)',
    'IWXXM Schematron pass (%)',
    'Converter errors',
    'Warnings',
  ],
};

/** GET the overview the page shows by default (last 30 days). */
async function fetchOverview(
  request: APIRequestContext,
  query = 'window=30d',
): Promise<Overview> {
  const response = await betaApi(request, 'GET', `/station-health/overview?${query}`);
  expect(response.status()).toBe(200);
  return (await response.json()) as Overview;
}

/** Open the page with Beta features on and wait for the table. */
async function openHealth(page: Page, path = '/station-health'): Promise<void> {
  await seedBetaDisplay(page);
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('health-page')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId(`health-row-${BAD}`)).toBeVisible({ timeout: 30_000 });
}

/** Station codes of the table rows, in order. */
async function rowCodes(page: Page): Promise<string[]> {
  return page
    .locator('[data-testid^="health-row-"]')
    .evaluateAll((nodes) =>
      nodes.map((node) => (node.getAttribute('data-testid') ?? '').slice(11)),
    );
}

/** Header texts without the screen-reader tip text or sort arrows. */
async function headerTexts(table: Locator): Promise<string[]> {
  return table.locator('thead th').evaluateAll((nodes) =>
    nodes.map((node) => {
      const clone = node.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('.bp-sr').forEach((sr) => sr.remove());
      return (clone.textContent ?? '').replace(/[▲▼]/g, '').replace(/\s+/g, ' ').trim();
    }),
  );
}

/** Header cell (`th`) of a sort button. */
function sortHeader(page: Page, key: string): Locator {
  return page.locator('th', { has: page.getByTestId(`health-sort-${key}`) });
}

/** Parse a CSV file with quoted cells and CRLF lines. */
function parseCsv(text: string): string[][] {
  return text
    .split('\r\n')
    .filter((line) => line.length > 0)
    .map((line) => {
      const cells: string[] = [];
      let cell = '';
      let quoted = false;
      for (let i = 0; i < line.length; i += 1) {
        const ch = line[i];
        if (quoted && ch === '"' && line[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else if (ch === '"') {
          quoted = !quoted;
        } else if (ch === ',' && !quoted) {
          cells.push(cell);
          cell = '';
        } else {
          cell += ch;
        }
      }
      cells.push(cell);
      return cells;
    });
}

/** Click a control and return the text of the file it downloads. */
async function downloadText(page: Page, control: Locator): Promise<Buffer> {
  const download = page.waitForEvent('download');
  await control.click();
  const file = await download;
  const filePath = await file.path();
  return fs.readFileSync(filePath);
}

/**
 * Tick a station checkbox with the keyboard (Space). The shell footer can
 * cover the lower rows, so a mouse click may land on the footer.
 */
async function tick(page: Page, code: string | undefined): Promise<void> {
  const box = page.getByTestId(`health-select-${code}`);
  await box.focus();
  await page.keyboard.press('Space');
}

/** Open the Needs action section. */
async function openNeedsAction(page: Page): Promise<void> {
  const toggle = page.getByTestId('health-act-toggle');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}

test.describe('Beta Station health', () => {
  // The 30-day overview and the date inputs are slow on a busy dev machine.
  test.describe.configure({ timeout: 120_000 });

  test('TC-BETA-HEALTH-001 verdict and tiles equal the API overview summary', async ({
    page,
    request,
  }) => {
    await openHealth(page);
    const data = await fetchOverview(request);
    const s = data.summary;
    await expect(page.getByTestId('health-verdict')).toContainText(
      s.met_count === s.station_count
        ? `All ${s.station_count} stations met WMO standards`
        : `${s.met_count} of ${s.station_count} stations met WMO standards`,
    );
    await expect(page.getByTestId('health-tile-rep')).toContainText(
      `${s.reporting_met_count} of ${s.station_count} met`,
    );
    await expect(page.getByTestId('health-tile-qual')).toContainText(
      `${s.quality_met_count} of ${s.station_count} met`,
    );
    await expect(page.getByTestId('health-tile-conv')).toContainText(
      `${s.error_total} errors at ${s.error_station_count} stations`,
    );
    expect((await rowCodes(page)).length).toBe(s.station_count);
    // Opposite state: "Show the N" filters to the stations that did not meet.
    const notMet = s.station_count - s.met_count;
    await page.getByTestId('health-verdict-show-bad').click();
    await expect(page.getByTestId('health-status')).toHaveValue('bad');
    expect((await rowCodes(page)).length).toBe(notMet);
    // No grade letters on the page.
    await expect(page.getByTestId('health-page')).not.toContainText(/\bGrade\b/);
  });

  test('TC-BETA-HEALTH-002 period select and the custom range', async ({ page }) => {
    await openHealth(page);
    const period = page.getByTestId('health-period');
    await expect(period).toHaveValue('30d');
    await expect(page.getByTestId('health-sub')).toHaveText(/ to .* · UTC$/);
    const answer = page.waitForResponse(
      (r) =>
        r.url().includes('/station-health/overview') && r.url().includes('window=1d'),
    );
    await period.selectOption('1d');
    expect((await answer).status()).toBe(200);
    await expect(page.getByTestId('health-sub')).toHaveText(
      /^\d+ \w{3} \d{2}:\d{2} to \d+ \w{3} \d{2}:\d{2} UTC$/,
    );
    await expect(page.getByTestId('health-range')).toHaveCount(0);

    await period.selectOption('custom');
    await expect(page.getByTestId('health-range')).toBeVisible();
    const today = new Date();
    const day = (offset: number) =>
      new Date(today.getTime() - offset * 86_400_000).toISOString().slice(0, 10);
    const valid = page.waitForResponse(
      (r) =>
        r.url().includes('/station-health/overview') &&
        r.url().includes(`from=${day(10)}`),
    );
    await page.getByTestId('health-range-from').fill(day(10));
    await page.getByTestId('health-range-to').fill(day(1));
    expect((await valid).status()).toBe(200);
    await expect(page.getByTestId('health-range-error')).toHaveCount(0);
    await expect(page.getByTestId(`health-row-${BAD}`)).toBeVisible();
    await expect(page.getByTestId('health-verdict')).toContainText('Chosen dates.');

    // from > to: the page says so and does not ask the API.
    await page.getByTestId('health-range-from').fill(day(0));
    await page.getByTestId('health-range-to').fill(day(2));
    await expect(page.getByTestId('health-range-error')).toHaveText(
      'The start date must be on or before the end date.',
    );
    await expect(page.getByTestId('health-range-from')).toHaveAttribute(
      'aria-invalid',
      'true',
    );

    // Older than 90 days: the API answers 400 and the page shows its text.
    const old = page.waitForResponse(
      (r) =>
        r.url().includes('/station-health/overview') &&
        r.url().includes(`from=${day(120)}`) &&
        r.url().includes(`to=${day(1)}`),
    );
    await page.getByTestId('health-range-from').fill(day(120));
    await page.getByTestId('health-range-to').fill(day(1));
    const oldAnswer = await old;
    expect(oldAnswer.status()).toBe(400);
    const detail = ((await oldAnswer.json()) as { detail: string }).detail;
    expect(detail).toContain('90 days');
    await expect(page.getByTestId('health-error-text')).toHaveText(detail);
    // Opposite state: a valid range again clears the error.
    await page.getByTestId('health-range-from').fill(day(5));
    await expect(page.getByTestId('health-error')).toHaveCount(0);
    await expect(page.getByTestId(`health-row-${BAD}`)).toBeVisible();
  });

  test('TC-BETA-HEALTH-003 each filter narrows the table and Clear filters resets', async ({
    page,
    request,
  }) => {
    await openHealth(page);
    const data = await fetchOverview(request);
    const all = data.stations.map((s) => s.icao).sort();
    const toggle = page.getByTestId('health-filters-toggle');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('health-filters')).toBeVisible();

    const expectRows = async (codes: string[]) => {
      await expect
        .poll(async () => (await rowCodes(page)).sort())
        .toEqual([...codes].sort());
    };
    const pick = (fn: (s: Overview['stations'][number]) => boolean) =>
      data.stations.filter(fn).map((s) => s.icao);

    await page.getByTestId('health-filter-icao').selectOption('NAM');
    await expectRows(pick((s) => s.icao_region === 'NAM'));
    await expect(toggle).toHaveText('Filters (1)');
    await page.getByTestId('health-filter-icao').selectOption('');

    await page.getByTestId('health-filter-wmo').selectOption('VI');
    await expectRows(pick((s) => s.wmo_region === 'VI'));
    await page.getByTestId('health-filter-wmo').selectOption('');

    const country = data.stations.find((s) => s.icao === 'SYCJ')?.country ?? 'Guyana';
    await page.getByTestId('health-filter-country').selectOption(country);
    await expectRows(pick((s) => s.country === country));
    await page.getByTestId('health-filter-country').selectOption('');

    await page.getByTestId('health-filter-group').selectOption('cmo');
    const cmo = pick((s) => s.cmo_member);
    await expectRows(cmo);
    if (cmo.length === 0) {
      await expect(page.getByTestId('health-empty')).toBeVisible();
      await expect(page.getByTestId('health-verdict')).toContainText(
        'No stations match these filters',
      );
      await expect(page.getByTestId('health-filter-group-hint')).toBeVisible();
    }
    await page.getByTestId('health-filter-group').selectOption('');

    const tafOnly = page.waitForResponse(
      (r) =>
        r.url().includes('/station-health/overview') && r.url().includes('product=taf'),
    );
    await page.getByTestId('health-filter-product').selectOption('taf');
    expect((await tafOnly).status()).toBe(200);
    await expect(page.getByTestId(`health-row-${BAD}`)).toBeVisible();

    // Two filters at once, then Clear filters resets every one.
    await page.getByTestId('health-filter-icao').selectOption('CAR');
    await page.getByTestId('health-filter-wmo').selectOption('IV');
    await expect(toggle).toHaveText('Filters (2)');
    await page.getByTestId('health-filters-clear').click();
    await expect(toggle).toHaveText('Filters');
    await expect(page.getByTestId('health-filter-icao')).toHaveValue('');
    await expect(page.getByTestId('health-filter-wmo')).toHaveValue('');
    await expect(page.getByTestId('health-filter-product')).toHaveValue('');
    await expectRows(all);
    // Opposite state: the panel closes with the toggle.
    await toggle.click();
    await expect(page.getByTestId('health-filters')).toHaveCount(0);
  });

  test('TC-BETA-HEALTH-004 search and the status select', async ({ page, request }) => {
    await openHealth(page);
    const data = await fetchOverview(request);
    const search = page.getByTestId('health-search');
    await search.fill(BAD);
    await expect.poll(() => rowCodes(page)).toEqual([BAD]);
    await expect(page.getByTestId('health-clear')).toBeVisible();
    const name = data.stations.find((s) => s.icao === BAD)?.name ?? '';
    await search.fill(name.toLowerCase());
    await expect.poll(() => rowCodes(page)).toContain(BAD);
    await search.fill('zzzz-no-station');
    await expect(page.getByTestId('health-empty')).toBeVisible();
    await page.getByTestId('health-empty-clear').click();
    await expect(search).toHaveValue('');
    expect((await rowCodes(page)).length).toBe(data.stations.length);
    await expect(page.getByTestId('health-clear')).toHaveCount(0);

    const status = page.getByTestId('health-status');
    const cases: [string, (s: Overview['stations'][number]) => boolean][] = [
      ['ok', (s) => s.wmo_met],
      ['bad', (s) => !s.wmo_met],
      ['rep', (s) => !s.reporting_met],
      ['qual', (s) => !s.quality_met],
      ['conv', (s) => s.errors > 0],
    ];
    for (const [value, fn] of cases) {
      await status.selectOption(value);
      const want = data.stations
        .filter(fn)
        .map((s) => s.icao)
        .sort();
      await expect.poll(async () => (await rowCodes(page)).sort()).toEqual(want);
    }
    await status.selectOption('all');
    expect((await rowCodes(page)).length).toBe(data.stations.length);
  });

  test('TC-BETA-HEALTH-005 the three tiles toggle the status and view', async ({
    page,
  }) => {
    await openHealth(page);
    for (const tile of ['rep', 'qual', 'conv']) {
      const button = page.getByTestId(`health-tile-${tile}`);
      await expect(button).toHaveAttribute('aria-pressed', 'false');
      await button.click();
      await expect(button).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByTestId('health-status')).toHaveValue(tile);
      await expect(page.getByTestId(`health-view-${tile}`)).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      // Opposite state: a second press turns the filter off.
      await button.click();
      await expect(button).toHaveAttribute('aria-pressed', 'false');
      await expect(page.getByTestId('health-status')).toHaveValue('all');
      await expect(page.getByTestId('health-view-comp')).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    }
  });

  test('TC-BETA-HEALTH-006 every Columns view shows its headers', async ({ page }) => {
    await openHealth(page);
    const table = page.getByTestId('health-table');
    for (const [view, headers] of Object.entries(VIEW_HEADERS)) {
      await page.getByTestId(`health-view-${view}`).click();
      await expect(page.getByTestId(`health-view-${view}`)).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await expect.poll(() => headerTexts(table)).toEqual(headers);
    }
  });

  test('TC-BETA-HEALTH-007 sort by Station and by a metric, both directions', async ({
    page,
    request,
  }) => {
    await openHealth(page);
    const data = await fetchOverview(request);
    const codes = data.stations.map((s) => s.icao);
    await page.getByTestId('health-sort-icao').click();
    await expect(sortHeader(page, 'icao')).toHaveAttribute('aria-sort', 'ascending');
    await expect.poll(() => rowCodes(page)).toEqual([...codes].sort());
    await page.getByTestId('health-sort-icao').click();
    await expect(sortHeader(page, 'icao')).toHaveAttribute('aria-sort', 'descending');
    await expect.poll(() => rowCodes(page)).toEqual([...codes].sort().reverse());

    await page.getByTestId('health-view-rep').click();
    const metric = 'taf_timeliness';
    await page.getByTestId(`health-sort-${metric}`).click();
    await expect(sortHeader(page, metric)).toHaveAttribute('aria-sort', 'ascending');
    await expect(sortHeader(page, 'icao')).toHaveAttribute('aria-sort', 'none');
    const value = (icao: string) =>
      data.stations.find((s) => s.icao === icao)?.metrics[metric] ?? null;
    const ordered = (dir: 1 | -1) =>
      [...codes].sort((a, b) => {
        const x = value(a);
        const y = value(b);
        if (x === y) {
          return a < b ? -1 : 1;
        }
        if (x === null) {
          return 1;
        }
        if (y === null) {
          return -1;
        }
        return (x < y ? -1 : 1) * dir;
      });
    await expect.poll(() => rowCodes(page)).toEqual(ordered(1));
    // The seeded bad station has the lowest value. Other local stations can tie
    // with it, and a tie sorts by station code, so compare values, not codes.
    expect(value((await rowCodes(page))[0] ?? '')).toBe(value(BAD));
    await page.getByTestId(`health-sort-${metric}`).click();
    await expect(sortHeader(page, metric)).toHaveAttribute('aria-sort', 'descending');
    await expect.poll(() => rowCodes(page)).toEqual(ordered(-1));
  });

  test('TC-BETA-HEALTH-008 tick to view or compare, at most four', async ({ page }) => {
    await openHealth(page);
    const open = page.getByTestId('health-compare-open');
    const selText = page.getByTestId('health-sel-text');
    await expect(open).toBeDisabled();
    await expect(selText).toHaveText('Pick a station, or tick up to 4 to compare');
    const codes = await rowCodes(page);
    const picks = [BAD, ...codes.filter((c) => c !== BAD)].slice(0, 5);

    await tick(page, picks[0]);
    await expect(open).toHaveText(`View ${picks[0]}`);
    await expect(selText).toHaveText('1 selected');
    await tick(page, picks[1]);
    await expect(open).toHaveText('Compare 2');
    await tick(page, picks[2]);
    await tick(page, picks[3]);
    await expect(open).toHaveText('Compare 4');
    await expect(selText).toHaveText('4 selected (most allowed)');
    // L10: the other boxes are disabled, and the "(most allowed)" line says why.
    const fifth = page.getByTestId(`health-select-${picks[4]}`);
    await expect(fifth).toBeDisabled();
    await expect(fifth).not.toBeChecked();
    await expect(fifth).toHaveAttribute('aria-describedby', 'health-sel-text');
    await expect(page.getByTestId(`health-select-${picks[3]}`)).toBeEnabled();
    await expect(open).toHaveText('Compare 4');

    await open.click();
    const compare = page.getByTestId('health-compare');
    await expect(compare).toBeVisible();
    await expect(page.getByTestId('health-compare-title')).toHaveText(
      'Comparing 4 stations',
    );
    // One row per compare metric (WMO standards, 4 reporting, 3 quality, 4 converter).
    await expect(compare.locator('tbody tr')).toHaveCount(12);
    for (const code of picks.slice(0, 4)) {
      await expect(page.getByTestId(`health-compare-wmo-${code}`)).toHaveText(
        /Met|Not met/,
      );
    }
    await expect(page.getByTestId(`health-compare-taf_timeliness-${BAD}`)).toHaveText(
      /▼\s*0/,
    );
    await expect(page.getByTestId('health-compare-feed')).toHaveCount(0);

    // Close keeps the selection; Clear selection removes it.
    await page.getByTestId('health-compare-close').click();
    await expect(compare).toHaveCount(0);
    await expect(selText).toHaveText('4 selected (most allowed)');
    await open.click();
    await page.getByTestId('health-compare-clear').click();
    await expect(compare).toHaveCount(0);
    await expect(selText).toHaveText('Pick a station, or tick up to 4 to compare');
    await expect(page.getByTestId(`health-select-${picks[0]}`)).not.toBeChecked();

    // One station: View, then Live feed.
    await tick(page, BAD);
    await open.click();
    await expect(page.getByTestId('health-compare-title')).toContainText(`${BAD} · `);
    await expect(page.getByTestId('health-compare-title')).toContainText('all metrics');
    await page.getByTestId('health-compare-feed').click();
    await expect(page).toHaveURL(new RegExp(`/live-feed\\?station=${BAD}$`));
  });

  test('TC-BETA-HEALTH-009 ?station=TTPP opens that station', async ({ page }) => {
    await openHealth(page, `/station-health?station=${BAD}`);
    await expect(page.getByTestId('health-compare')).toBeVisible();
    await expect(page.getByTestId('health-compare-title')).toContainText(`${BAD} · `);
    await expect(page.getByTestId(`health-select-${BAD}`)).toBeChecked();
    await expect(page.getByTestId('health-compare-open')).toHaveText(`View ${BAD}`);
  });

  test('TC-BETA-HEALTH-010 Export CSV has a header and one row per shown station', async ({
    page,
  }) => {
    await openHealth(page);
    await page.getByTestId('health-status').selectOption('bad');
    const shown = await rowCodes(page);
    const rows = parseCsv(
      (await downloadText(page, page.getByTestId('health-export-csv'))).toString(
        'utf8',
      ),
    );
    expect(rows[0]?.[0]).toBe('Station');
    expect(rows.length).toBe(shown.length + 1);
    expect(rows.slice(1).map((r) => r[0])).toEqual(shown);
    for (const row of rows) {
      expect(row.length).toBe(rows[0]?.length);
      for (const cell of row) {
        expect(cell).not.toMatch(/^[=+\-@]/);
      }
    }
  });

  test('TC-BETA-HEALTH-011 Export CSV escapes a cell that starts with =', async ({
    page,
  }) => {
    await page.route('**/api/v1/station-health/overview**', async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as {
        stations: { icao: string; name: string }[];
      };
      for (const s of body.stations) {
        if (s.icao === BAD) {
          s.name = '=HYPERLINK("http://example.test")';
        }
      }
      await route.fulfill({ response, json: body });
    });
    await openHealth(page);
    await page.getByTestId('health-search').fill(BAD);
    await expect.poll(() => rowCodes(page)).toEqual([BAD]);
    const rows = parseCsv(
      (await downloadText(page, page.getByTestId('health-export-csv'))).toString(
        'utf8',
      ),
    );
    expect(rows.length).toBe(2);
    expect(rows[1]?.[1]).toBe(`'=HYPERLINK("http://example.test")`);
    for (const cell of rows[1] ?? []) {
      expect(cell).not.toMatch(/^[=+\-@]/);
    }
  });

  test('TC-BETA-HEALTH-012 audit report: PDF, CSV, required choices, Escape', async ({
    page,
  }) => {
    await openHealth(page);
    const opener = page.getByTestId('health-audit-open');
    await opener.click();
    const drawer = page.getByTestId('health-audit');
    await expect(drawer).toBeVisible();
    await expect(page.getByTestId('health-audit-format-pdf')).toBeChecked();
    const pdf = await downloadText(page, page.getByTestId('health-audit-generate'));
    expect(pdf.subarray(0, 4).toString('latin1')).toBe('%PDF');
    await expect(page.getByTestId('health-audit-done')).toContainText(
      'Report downloaded:',
    );

    await page.getByTestId('health-audit-format-csv').check();
    const csv = await downloadText(page, page.getByTestId('health-audit-generate'));
    const text = csv.toString('utf8');
    expect(text.length).toBeGreaterThan(0);
    expect(text).toContain(BAD);
    await expect(page.getByTestId('health-audit-done')).toContainText('.csv');

    // At least one measure and one part are required.
    for (const key of ['icao_opmet', 'wdqms']) {
      await page.getByTestId(`health-audit-measure-${key}`).uncheck();
    }
    await expect(page.getByTestId('health-audit-measure-error')).toHaveText(
      'Choose at least one measure.',
    );
    await expect(page.getByTestId('health-audit-generate')).toBeDisabled();
    await page.getByTestId('health-audit-measure-wdqms').check();
    await expect(page.getByTestId('health-audit-measure-error')).toHaveCount(0);
    for (const key of ['metrics', 'below_target', 'incidents', 'definitions']) {
      await page.getByTestId(`health-audit-include-${key}`).uncheck();
    }
    await expect(page.getByTestId('health-audit-include-error')).toHaveText(
      'Choose at least one part to include.',
    );
    await expect(page.getByTestId('health-audit-generate')).toBeDisabled();

    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);
    await expect(opener).toBeFocused();
  });

  test('TC-BETA-HEALTH-013 Needs action lists TTPP TAF timeliness and View TAFs opens the feed', async ({
    page,
    request,
  }) => {
    await openHealth(page);
    const data = await fetchOverview(request);
    expect(data.stations.find((s) => s.icao === BAD)?.metrics.taf_timeliness).toBe(0);
    await openNeedsAction(page);
    const row = page.getByTestId(`health-act-below-${BAD}-taf_timeliness`);
    await expect(row).toBeVisible();
    await expect(row).toContainText(`${BAD} · TAF timeliness 0%`);
    await expect(row).toContainText('Below target');
    await page.getByTestId(`health-act-feed-${BAD}-taf_timeliness`).click();
    await expect(page).toHaveURL(
      new RegExp(`/live-feed\\?station=${BAD}&product=TAF$`),
    );
  });

  test('TC-BETA-HEALTH-014 signed out: Open incident and Set schedules are locked', async ({
    page,
  }) => {
    await openHealth(page);
    await openNeedsAction(page);
    await page.getByTestId(`health-act-incident-${BAD}-taf_timeliness`).click();
    await expect(page.getByTestId('health-incident-lock')).toBeVisible();
    await expect(page.getByTestId('health-incident-lock')).toContainText(
      'Sign in to open an incident',
    );
    await expect(page.getByTestId('health-inc-submit')).toHaveCount(0);
    await page.getByTestId('health-incident-close').click();
    await expect(page.getByTestId('health-incident')).toHaveCount(0);

    await page.getByTestId('health-act-set-schedules').click();
    await expect(page.getByTestId('health-schedules-lock')).toContainText(
      'Sign in to set schedules',
    );
    await expect(page.getByTestId('health-sched-save')).toHaveCount(0);
    await page.getByTestId('health-schedules-lock-sign-in').click();
    await expect(page).toHaveURL(/\/login/);
  });

  test('TC-BETA-HEALTH-015 incident: open, log, edit, close, reopen; another user cannot edit', async ({
    page,
    browser,
    request,
  }) => {
    test.skip(!betaAuthAvailable(), 'Local test signing key is missing');
    const sub = randomUUID();
    const token = await signInBeta(page, sub);
    await openHealth(page);
    await openNeedsAction(page);
    await page.getByTestId(`health-act-incident-${BAD}-taf_timeliness`).click();
    await expect(page.getByTestId('health-inc-station')).toHaveValue(BAD);
    await expect(page.getByTestId('health-inc-metric')).toHaveValue('taf_timeliness');

    // A title is required.
    await page.getByTestId('health-inc-submit').click();
    await expect(page.getByTestId('health-inc-title-error')).toHaveText(
      'Enter a title.',
    );

    const title = `E2E TAF late ${sub.slice(0, 8)}`;
    await page.getByTestId('health-inc-title').fill(title);
    await page.getByTestId('health-inc-detail').fill('Link outage at the AFTN switch.');
    await page.getByTestId('health-inc-action').fill('Restart the link.');
    await page.getByTestId('health-inc-submit').click();
    await expect(page.getByTestId('health-inc-done')).toHaveText(
      `✓ Incident opened for ${BAD}.`,
    );
    let id = '';
    try {
      await page.getByTestId('health-inc-show-log').click();
      const log = page.getByTestId('health-log');
      await expect(log).toBeVisible();
      const item = log.locator('[data-testid^="health-log-item-"]', { hasText: title });
      await expect(item).toBeVisible();
      id = ((await item.getAttribute('data-testid')) ?? '').slice(
        'health-log-item-'.length,
      );
      expect(id).toMatch(/^[0-9a-f-]{36}$/);
      await expect(item).toContainText('Restart the link.');

      await page.getByTestId(`health-log-edit-${id}`).click();
      const drawer = page.getByTestId('health-incident');
      await expect(drawer).toContainText('Edit incident');
      await expect(page.getByTestId('health-inc-header')).toContainText(title);
      await page.getByTestId('health-inc-action').fill('Moved to the backup link.');
      await page.getByTestId('health-inc-submit').click();
      await expect(page.getByTestId('health-inc-done')).toHaveText('✓ Changes saved.');
      await page.getByTestId('health-inc-status').click();
      await expect(page.getByTestId('health-inc-done')).toHaveText(
        '✓ Incident closed.',
      );
      await expect(page.getByTestId('health-inc-header')).toContainText('Closed');
      await page.getByTestId('health-inc-status').click();
      await expect(page.getByTestId('health-inc-done')).toHaveText(
        '✓ Incident reopened.',
      );
      await expect(page.getByTestId('health-inc-header')).toContainText('Open');

      const stored = await betaApi(
        request,
        'GET',
        '/station-health/incidents?status=open',
      );
      const listed = (
        (await stored.json()) as {
          incidents: { id: string; corrective_action: string }[];
        }
      ).incidents.find((i) => i.id === id);
      expect(listed?.corrective_action).toBe('Moved to the backup link.');

      // Another operator sees it in the log without Edit and cannot PATCH it.
      const other = await browser.newContext();
      const otherPage = await other.newPage();
      const otherToken = await signInBeta(otherPage, randomUUID());
      await openHealth(otherPage);
      await openNeedsAction(otherPage);
      await otherPage.getByTestId('health-act-log').click();
      const otherItem = otherPage.getByTestId(`health-log-item-${id}`);
      await expect(otherItem).toBeVisible();
      await expect(otherItem).toContainText('Opened by another operator');
      await expect(otherPage.getByTestId(`health-log-edit-${id}`)).toHaveCount(0);
      const denied = await betaApi(
        request,
        'PATCH',
        `/station-health/incidents/${id}`,
        {
          token: otherToken,
          data: { status: 'closed' },
        },
      );
      expect(denied.status()).toBe(404);
      await other.close();
    } finally {
      if (id) {
        await betaApi(request, 'PATCH', `/station-health/incidents/${id}`, {
          token,
          data: { status: 'closed' },
        });
      }
    }
  });

  test('TC-BETA-HEALTH-016 schedules: validate, save, list, overview, delete', async ({
    page,
    request,
  }) => {
    test.skip(!betaAuthAvailable(), 'Local test signing key is missing');
    const token = await signInBeta(page, randomUUID());
    try {
      await openHealth(page);
      await openNeedsAction(page);
      await page.getByTestId('health-act-set-schedules').click();
      const drawer = page.getByTestId('health-schedules');
      await expect(drawer).toBeVisible();
      await page.getByTestId('health-sched-station').selectOption(BAD);

      // Part time with from after to is refused.
      await page.getByTestId('health-sched-operating-P').check();
      await page.getByTestId('health-sched-from').fill('22');
      await page.getByTestId('health-sched-to').fill('10');
      await page.getByTestId('health-sched-save').click();
      await expect(page.getByTestId('health-sched-to-error')).toHaveText(
        'The end hour must be after the start hour.',
      );
      await expect(page.getByTestId('health-sched-done')).toHaveCount(0);

      await page.getByTestId('health-sched-interval-60').check();
      await page.getByTestId('health-sched-operating-F').check();
      await page.getByTestId('health-sched-taf').selectOption('24');
      await page.getByTestId('health-sched-save').click();
      await expect(page.getByTestId('health-sched-done')).toHaveText(
        `✓ Schedule saved for ${BAD}.`,
      );
      const item = page.getByTestId(`health-sched-item-${BAD}`);
      await expect(item).toContainText('Set by you');
      await expect(item).toContainText('METAR every 60 min');

      const data = await fetchOverview(request);
      expect(data.stations.find((s) => s.icao === BAD)?.has_schedule).toBe(true);
      await page.getByTestId('health-schedules-close').click();
      await page.getByTestId('health-view-rep').click();
      await expect(
        page.getByTestId(`health-cell-${BAD}-metar_availability`),
      ).toHaveText(/\d/);

      // Delete asks first, then removes the schedule.
      await page.getByTestId('health-act-set-schedules').click();
      await page.getByTestId(`health-sched-edit-${BAD}`).click();
      await page.getByTestId('health-sched-delete').click();
      const confirm = page.getByTestId('health-sched-confirm');
      await expect(confirm).toBeVisible();
      await expect(confirm).toContainText('Delete this schedule?');
      await page.getByTestId('health-sched-confirm-delete').click();
      await expect(page.getByTestId('health-sched-done')).toHaveText(
        `✓ Schedule deleted for ${BAD}.`,
      );
      await expect(page.getByTestId(`health-sched-item-${BAD}`)).toHaveCount(0);
      const after = await fetchOverview(request);
      expect(after.stations.find((s) => s.icao === BAD)?.has_schedule).toBe(false);
    } finally {
      await betaApi(request, 'DELETE', `/station-health/schedules/${BAD}`, { token });
    }
  });

  test('TC-BETA-HEALTH-017 Turn on Schematron and How each metric is measured', async ({
    page,
  }) => {
    await openHealth(page);
    await openNeedsAction(page);
    const button = page.getByTestId('health-act-schematron-btn');
    await expect(button).toHaveAttribute('aria-expanded', 'false');
    await button.click();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('health-act-schematron-note')).toHaveText(
      'Schematron in monitoring is set by the service operator, not on this page. [confirm how]',
    );

    const how = page.getByTestId('health-how-toggle');
    await expect(how).toHaveAttribute('aria-expanded', 'false');
    await how.click();
    await expect(how).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('health-how-target')).toContainText(
      '95% for availability and timeliness',
    );
    // One section open at a time.
    await expect(page.getByTestId('health-act-toggle')).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  test('TC-BETA-HEALTH-018 API error shows Try again, which recovers', async ({
    page,
  }) => {
    await seedBetaDisplay(page);
    await page.route('**/api/v1/station-health/overview**', (route) => route.abort());
    await page.goto('/station-health', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('health-error')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('health-error-text')).toHaveText(
      'Could not load this data. Check your connection and try again.',
    );
    await page.unroute('**/api/v1/station-health/overview**');
    await page.getByTestId('health-retry').click();
    await expect(page.getByTestId('health-error')).toHaveCount(0);
    await expect(page.getByTestId(`health-row-${BAD}`)).toBeVisible({
      timeout: 30_000,
    });
  });

  test('TC-BETA-HEALTH-019 API writes need sign-in; oversized bodies get 413', async ({
    request,
  }) => {
    const id = randomUUID();
    const writes: [Parameters<typeof betaApi>[1], string, unknown][] = [
      [
        'POST',
        '/station-health/incidents',
        {
          icao: BAD,
          metric_id: 'taf_timeliness',
          title: 'x',
          detail: '',
          corrective_action: '',
        },
      ],
      ['PATCH', `/station-health/incidents/${id}`, { status: 'closed' }],
      [
        'PATCH',
        `/station-health/schedules/${BAD}`,
        {
          metar_interval_minutes: 60,
          operating: 'F',
          operating_hours_utc: null,
          taf_type_hours: 24,
        },
      ],
      ['DELETE', `/station-health/schedules/${BAD}`, undefined],
    ];
    for (const [method, apiPath, data] of writes) {
      const response = await betaApi(request, method, apiPath, { data });
      expect(response.status(), `${method} ${apiPath}`).toBe(401);
    }
    test.skip(!betaAuthAvailable(), 'Local test signing key is missing');
    const token = mintBetaToken(randomUUID());
    const big = await betaApi(request, 'POST', '/station-health/incidents', {
      token,
      data: {
        icao: BAD,
        metric_id: 'taf_timeliness',
        title: 'Oversized',
        detail: 'x'.repeat(20 * 1024),
        corrective_action: '',
      },
    });
    expect(big.status()).toBe(413);
  });

  test('TC-BETA-HEALTH-020 keyboard only: Tab to a sort button and press Enter', async ({
    page,
  }) => {
    await openHealth(page);
    await page.getByTestId('health-search').focus();
    let found = false;
    for (let i = 0; i < 40 && !found; i += 1) {
      await page.keyboard.press('Tab');
      found = await page
        .getByTestId('health-sort-icao')
        .evaluate((el) => el === document.activeElement);
    }
    expect(found).toBe(true);
    await page.keyboard.press('Enter');
    await expect(sortHeader(page, 'icao')).toHaveAttribute('aria-sort', 'ascending');
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('health-sort-wmo')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(sortHeader(page, 'wmo')).toHaveAttribute('aria-sort', 'ascending');
    await expect(sortHeader(page, 'icao')).toHaveAttribute('aria-sort', 'none');
  });

  test('TC-BETA-HEALTH-021 M5: the page never scrolls sideways (390px, and 820px with large text)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openHealth(page);
    const sideways = () =>
      page.evaluate(
        () =>
          document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
    expect(await sideways()).toBeLessThanOrEqual(0);
    const box = page.getByTestId('health-table').locator('xpath=..');
    expect(await box.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    await page.getByTestId(`health-station-${BAD}`).click();
    await expect(page.getByTestId('health-compare')).toBeVisible();
    expect(await sideways()).toBeLessThanOrEqual(0);
    await page.setViewportSize({ width: 820, height: 1180 });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '22.4px';
    });
    expect(await sideways()).toBeLessThanOrEqual(0);
  });

  test('TC-BETA-HEALTH-022 L8: viewing a station writes ?station= and reload keeps it', async ({
    page,
  }) => {
    await openHealth(page);
    await page.getByTestId(`health-station-${BAD}`).click();
    await expect(page).toHaveURL(new RegExp(`/station-health\\?station=${BAD}$`));
    await expect(page.getByTestId('health-compare-title')).toBeFocused();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('health-compare-title')).toContainText(`${BAD} · `);
    await page.getByTestId('health-compare-close').click();
    await expect(page).toHaveURL(/\/station-health$/);
  });

  test('TC-BETA-HEALTH-023 L2: sort and station buttons have a 44px hit area', async ({
    page,
  }) => {
    await openHealth(page);
    for (const id of ['health-sort-icao', `health-station-${BAD}`]) {
      const h = await page
        .getByTestId(id)
        .evaluate((el) => el.getBoundingClientRect().height);
      // Sub-pixel layout can give 43.99997 for a 44px box.
      expect(Math.round(h)).toBeGreaterThanOrEqual(44);
    }
  });

  test('TC-BETA-HEALTH-024 H4: three clicks on Open incident in one tick send one POST', async ({
    page,
    request,
  }) => {
    test.skip(!betaAuthAvailable(), 'Local test signing key is missing');
    const token = await signInBeta(page, randomUUID());
    await openHealth(page);
    await openNeedsAction(page);
    const opener = page.getByTestId(`health-act-incident-${BAD}-taf_timeliness`);
    await opener.click();
    await page.getByTestId('health-inc-title').fill('E2E H4 one request');
    let posts = 0;
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().includes('/station-health/incidents')) {
        posts += 1;
      }
    });
    await page.getByTestId('health-inc-submit').evaluate((el) => {
      const button = el as HTMLButtonElement;
      button.click();
      button.click();
      button.click();
    });
    await expect(page.getByTestId('health-inc-done')).toBeVisible();
    const list = await betaApi(
      request,
      'GET',
      '/station-health/incidents?status=open',
      {
        token,
      },
    );
    const mine = (
      (await list.json()) as { incidents: { id: string; opened_by_me: boolean }[] }
    ).incidents.filter((i) => i.opened_by_me);
    try {
      expect(posts).toBe(1);
      expect(mine).toHaveLength(1);
      // L1: closing the drawer gives focus back to the button that opened it.
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('health-incident')).toBeHidden();
      await expect(opener).toBeFocused();
    } finally {
      for (const i of mine) {
        await betaApi(request, 'PATCH', `/station-health/incidents/${i.id}`, {
          token,
          data: { status: 'closed' },
        });
      }
    }
  });
});
