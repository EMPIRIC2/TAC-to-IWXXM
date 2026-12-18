/**
 * F39 Station health — per-station search, typeahead panel, stat tiles (mocked routes).
 *
 * [Corpus: product §F39] [Corpus: api §Station health] [Corpus: tests]
 */
import { expect, test, type Page } from '@playwright/test';
import { openBetaNavItem, openPublicConverter } from './playwright-e2e-helpers';

const TIER1_IDS = [
  'metar_availability',
  'metar_timeliness',
  'taf_availability',
  'taf_timeliness',
  'tac_syntax_validity',
  'iwxxm_xsd_pass',
  'iwxxm_schematron_pass',
  'metar_rule_conformance',
  'taf_rule_conformance',
];

function dims(score: number, band: string, numerator: number, denominator: number) {
  return TIER1_IDS.map((id) => ({
    id,
    label: id.replaceAll('_', ' '),
    score_pct: score,
    band,
    numerator,
    denominator,
    source: 'ICAO Annex 3',
  }));
}

const STATIONS = [
  {
    icao: 'TTPP',
    name: 'Piarco Intl',
    wmo_region: 'IV',
    overall_grade: 'A',
    overall_score: 97,
    products: [],
    tier1_dimensions: dims(97, 'A', 19, 20),
  },
  {
    icao: 'MZBZ',
    name: 'Belize Philip Goldson Intl',
    wmo_region: 'IV',
    overall_grade: 'F',
    overall_score: 0,
    products: [],
    tier1_dimensions: dims(0, 'F', 0, 20),
  },
  {
    icao: 'MKJP',
    name: 'Kingston Norman Manley',
    wmo_region: 'IV',
    overall_grade: 'B',
    overall_score: 88,
    products: [],
    tier1_dimensions: dims(88, 'B', 17, 20),
  },
];

function listBody(stations: typeof STATIONS) {
  const counts: Record<string, number> = { A: 0, B: 0, C: 0, D: 0, F: 0 };
  for (const row of stations) {
    counts[row.overall_grade] = (counts[row.overall_grade] ?? 0) + 1;
  }
  return {
    window: '6h',
    computed_at: '2026-12-08T12:00:00Z',
    stations,
    summary: { station_count: stations.length, grade_counts: counts },
  };
}

function seriesBody() {
  const points = Array.from({ length: 30 }, (_, index) => {
    const day = String(index + 1).padStart(2, '0');
    const score = index === 13 ? 72 : 96;
    return {
      t: `2026-11-${day}T00:00:00Z`,
      score_pct: score,
      band: score < 80 ? 'C' : 'A',
      numerator: Math.round(score / 5),
      denominator: 20,
    };
  });
  return {
    icao: 'TTPP',
    metric: 'metar_availability',
    window: '30d',
    bucket: '1d',
    computed_at: '2026-12-08T12:00:00Z',
    points,
  };
}

async function mockStationHealth(page: Page): Promise<void> {
  await page.route('**/api/v1/station-health/metrics', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        metrics: TIER1_IDS.map((id) => ({
          id,
          label: id.replaceAll('_', ' '),
          description: `Tier 1 ${id}`,
          unit: 'percent',
          higher_is_better: true,
        })),
      }),
    });
  });
  await page.route('**/api/v1/station-health/eval-benchmark**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        computed_at: '2026-12-08T12:00:00Z',
        window_hours: 24,
        products: ['metar', 'taf'],
        partial_decode_count: 1,
        lint_count: 4,
        top_lint_codes: [],
        convert_failure_count: 0,
        iwxxm_validation: { pass: 40, fail: 2, skip: 0 },
        failure_locations: [],
        product_breakdown: [],
        icao_filter: null,
      }),
    });
  });
  await page.route('**/api/v1/station-health/stations?**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        stations: [
          { icao: 'TTPP', name: 'Piarco Intl', wmo_region: 'IV', overall_grade: 'A' },
        ],
      }),
    });
  });
  await page.route('**/api/v1/station-health/TTPP/series?**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(seriesBody()),
    });
  });
  await page.route('**/api/v1/station-health/TTPP', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        icao: 'TTPP',
        name: 'Piarco Intl',
        wmo_region: 'IV',
        record_count: 240,
        windows: {
          '6h': {
            overall_grade: 'A',
            overall_score: 97,
            grading_profile: 'car-cmo-v1',
            tier1_dimensions: dims(97, 'A', 19, 20),
            products: [],
            tier2_counts: { maintenance_auto: 1 },
            issue_code_counts: { 'METAR-013': 2 },
          },
          '1d': { overall_grade: 'A', overall_score: 96 },
          '30d': { overall_grade: 'B', overall_score: 90 },
          '90d': { overall_grade: 'B', overall_score: 89 },
        },
      }),
    });
  });
  await page.route('**/api/v1/station-health?**', async (route) => {
    const url = new URL(route.request().url());
    const icao = url.searchParams.get('icao');
    const q = url.searchParams.get('q');
    let rows = STATIONS;
    if (icao) {
      const wanted = icao.split(',');
      rows = STATIONS.filter((row) => wanted.includes(row.icao));
    } else if (q) {
      const needle = q.toLowerCase();
      rows = STATIONS.filter(
        (row) =>
          row.icao.toLowerCase().startsWith(needle) ||
          row.name.toLowerCase().includes(needle),
      );
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(listBody(rows)),
    });
  });
}

async function openStationHealth(page: Page): Promise<void> {
  await mockStationHealth(page);
  await openPublicConverter(page);
  await openBetaNavItem(page, 'stations');
  await expect(page.getByTestId('station-health-page')).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByTestId('station-health-row-TTPP')).toBeVisible({
    timeout: 15_000,
  });
}

test.describe('F39 Station health', () => {
  test('TC-SH-016 station search narrows the matrix', async ({ page }) => {
    await openStationHealth(page);
    await expect(page.getByTestId('station-health-row-MZBZ')).toBeVisible();
    await expect(page.getByTestId('station-health-tier1-row-count')).toHaveText(
      '3 stations in matrix',
    );
    await page.getByTestId('station-health-station-search').fill('TTPP, MKJP');
    await expect(page.getByTestId('station-health-tier1-row-count')).toHaveText(
      '2 stations in matrix',
      { timeout: 15_000 },
    );
    // Opposite state: MZBZ was visible above before the ICAO list filter.
    await expect(page.getByTestId('station-health-row-MZBZ')).toHaveCount(0);
    await expect(page.getByTestId('station-health-row-TTPP')).toBeVisible();
    await expect(page.getByTestId('station-health-row-MKJP')).toBeVisible();
  });

  test('TC-SH-017 suggestion click opens the station panel with grade tiles and sparkline', async ({
    page,
  }) => {
    await openStationHealth(page);
    const search = page.getByTestId('station-health-station-search');
    await search.click();
    await search.fill('tt');
    await page
      .getByTestId('station-health-station-suggestion-TTPP')
      .click({ timeout: 15_000 });
    await expect(search).toHaveValue('TTPP');
    await expect(page.getByTestId('station-health-station-panel')).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId('station-health-panel-icao')).toHaveText('TTPP');
    await expect(page.getByTestId('station-health-panel-window-6h')).toContainText('A');
    await expect(page.getByTestId('station-health-panel-window-30d')).toContainText(
      'B',
    );
    await expect(page.getByTestId('station-health-sparkline-bar')).toHaveCount(30);
    await expect(page.getByTestId('station-health-sparkline-caption')).toContainText(
      'Lowest 72 % on 14 Nov',
    );
    await expect(
      page.getByTestId('station-health-panel-dim-metar_availability'),
    ).toContainText('19 / 20');
    await expect(page).toHaveURL(/station=TTPP/);
    await page.getByTestId('station-health-panel-close').click();
    // Opposite state: the panel was visible above before Close panel.
    await expect(page.getByTestId('station-health-station-panel')).toHaveCount(0);
    await expect(page).not.toHaveURL(/station=/);
  });

  test('TC-SH-018 stat tiles show counts', async ({ page }) => {
    await openStationHealth(page);
    await expect(page.getByTestId('station-health-stats')).toBeVisible();
    await expect(page.getByTestId('station-health-stat-graded')).toContainText('3');
    await expect(page.getByTestId('station-health-grade-count-A')).toHaveText('A: 1');
    await expect(page.getByTestId('station-health-grade-count-F')).toHaveText('F: 1');
    await expect(page.getByTestId('station-health-stat-below-line')).toContainText('2');
    await expect(page.getByTestId('station-health-stat-silent-list')).toHaveText(
      'MZBZ',
    );
    await expect(page.getByTestId('station-health-eval-one-liner')).toContainText(
      'Partial decode 1 · Lint 4',
      { timeout: 15_000 },
    );
    await page.getByTestId('station-health-eval-toggle').click();
    await expect(page.getByTestId('station-health-eval-stats')).toBeVisible();
  });
});
