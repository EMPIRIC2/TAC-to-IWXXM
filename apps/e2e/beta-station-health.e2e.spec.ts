/**
 * Beta Station health page (`/station-health`) end to end against the real
 * local API: verdict and tiles, period and custom range, filters, search,
 * status, Columns views, sort, compare (up to four) and `?station=`.
 *
 * Every count the page shows is checked against the API overview fetched in
 * the same test. The reports and incidents specs are in
 * `beta-station-health-actions.e2e.spec.ts`; the error state, API limits,
 * keyboard and layout are in `beta-station-health-access.e2e.spec.ts`.
 *
 * [Corpus: ui-style] [Corpus: api] [Corpus: fr FR-090..FR-097]
 * [Corpus: tech-spec TR-13..TR-16] [Corpus: product §F39] [Corpus: tests]
 */
import { expect, test, type Page, type Response } from '@playwright/test';

import {
  BAD,
  type Overview,
  VIEW_HEADERS,
  fetchOverview,
  headerTexts,
  openHealth,
  rowCodes,
  sortHeader,
  tick,
} from './beta-station-health-helpers';

/** The table shows exactly the stations of one overview answer. */
async function expectRowsOf(page: Page, answer: Response): Promise<void> {
  const { stations } = (await answer.json()) as Overview;
  await expect
    .poll(async () => (await rowCodes(page)).sort())
    .toEqual(stations.map((s) => s.icao).sort());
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
    // Opposite state: the custom period below shows the range fields.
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
    const validAnswer = await valid;
    expect(validAnswer.status()).toBe(200);
    // Opposite state: a start date after the end date shows this error below.
    await expect(page.getByTestId('health-range-error')).toHaveCount(0);
    // Hosted sites hold real stations, so compare with the answer, not a demo station.
    await expectRowsOf(page, validAnswer);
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
    const again = page.waitForResponse(
      (r) =>
        r.url().includes('/station-health/overview') &&
        r.url().includes(`from=${day(5)}`) &&
        r.url().includes(`to=${day(1)}`),
    );
    await page.getByTestId('health-range-from').fill(day(5));
    const againAnswer = await again;
    await expect(page.getByTestId('health-error')).toHaveCount(0);
    await expectRowsOf(page, againAnswer);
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

    const country =
      data.stations.find((s) => s.icao === 'SYCJ')?.country ??
      data.stations.find((s) => s.country)?.country ??
      '';
    expect(country).not.toBe('');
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
    const tafAnswer = await tafOnly;
    expect(tafAnswer.status()).toBe(200);
    await expectRowsOf(page, tafAnswer);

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
    // Opposite state: Clear was visible while the search had text.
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
    // Opposite state: the Live feed button shows for one station, below.
    await expect(page.getByTestId('health-compare-feed')).toHaveCount(0);

    // Close keeps the selection; Clear selection removes it.
    // Opposite state: the compare panel was visible before each press.
    await page.getByTestId('health-compare-close').click();
    await expect(compare).toHaveCount(0);
    await expect(selText).toHaveText('4 selected (most allowed)');
    await open.click();
    await expect(compare).toBeVisible();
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
});
