/**
 * F39 Station health — search narrows the table and a picked station opens
 * the compare section (Beta page, mocked overview route).
 *
 * The redesign replaced the typeahead station panel with the compare
 * section, and removed the grade tiles, sparkline and eval stats. The full
 * flow against the real API is in `beta-station-health.e2e.spec.ts`.
 *
 * [Corpus: product §F39] [Corpus: api §Station health] [Corpus: fr FR-090..FR-097]
 * [Corpus: tests]
 */
import { expect, test, type Page } from '@playwright/test';
import { openBetaNavItem, openPublicConverter } from './playwright-e2e-helpers';

const METRIC_IDS = [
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

/** One overview station row with every metric at `pct`. */
function station(icao: string, name: string, pct: number) {
  const met = pct >= 95;
  return {
    icao,
    name,
    country: 'Test country',
    icao_region: 'CAR',
    wmo_region: 'IV',
    cmo_member: false,
    metrics: Object.fromEntries(METRIC_IDS.map((id) => [id, pct])),
    reporting_met: met,
    quality_met: met,
    wmo_met: met,
    lowest: { metric_id: 'metar_availability', pct },
    received: 20,
    converted_pct: 100,
    errors: 0,
    warnings: 0,
    top_issue: null,
    has_schedule: true,
  };
}

const STATIONS = [
  station('TTPP', 'Piarco Intl', 97),
  station('MZBZ', 'Belize Philip Goldson Intl', 0),
  station('MKJP', 'Kingston Norman Manley', 88),
];

function overviewBody() {
  const met = STATIONS.filter((s) => s.wmo_met).length;
  return {
    window: '30d',
    range: { start: '2026-11-08T12:00:00Z', end: '2026-12-08T12:00:00Z' },
    computed_at: '2026-12-08T12:00:00Z',
    target_pct: 95,
    target_note: '',
    cmo_criteria: { label: 'CMO criteria', configured: false, note: 'not set up' },
    schematron_in_monitoring: false,
    stations: STATIONS,
    summary: {
      station_count: STATIONS.length,
      met_count: met,
      reporting_met_count: met,
      quality_met_count: met,
      error_total: 0,
      error_station_count: 0,
      worst_error_station: null,
    },
    needs_action: {
      below_target: [],
      stations_without_schedule: 0,
      open_incidents: 0,
      schematron_not_run: false,
    },
    countries: ['Test country'],
  };
}

async function openStationHealth(page: Page): Promise<void> {
  await page.route('**/api/v1/station-health/overview**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(overviewBody()),
    });
  });
  await openPublicConverter(page);
  await openBetaNavItem(page, 'stations');
  await expect(page.getByTestId('health-page')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('health-row-TTPP')).toBeVisible({ timeout: 15_000 });
}

test.describe('F39 Station health', () => {
  test('TC-SH-016 station search narrows the table', async ({ page }) => {
    await openStationHealth(page);
    await expect(page.getByTestId('health-row-MZBZ')).toBeVisible();
    await expect(page.getByTestId('health-foot')).toContainText(
      'Showing 3 of 3 stations',
    );
    await page.getByTestId('health-search').fill('Kingston');
    await expect(page.getByTestId('health-foot')).toContainText(
      'Showing 1 of 3 stations',
    );
    // Opposite state: MZBZ was visible above before the search.
    await expect(page.getByTestId('health-row-MZBZ')).toHaveCount(0);
    await expect(page.getByTestId('health-row-TTPP')).toHaveCount(0);
    await expect(page.getByTestId('health-row-MKJP')).toBeVisible();
  });

  test('TC-SH-017 a picked station opens the compare section with its metrics', async ({
    page,
  }) => {
    await openStationHealth(page);
    await page.getByTestId('health-station-TTPP').click();
    const compare = page.getByTestId('health-compare');
    await expect(compare).toBeVisible();
    await expect(page.getByTestId('health-compare-title')).toHaveText(
      'TTPP · Piarco Intl: all metrics',
    );
    await expect(page.getByTestId('health-compare-metar_availability-TTPP')).toHaveText(
      '97',
    );
    await expect(page.getByTestId('health-compare-wmo-TTPP')).toContainText('Met');
    await page.getByTestId('health-compare-close').click();
    // Opposite state: the compare section was visible above before Close.
    await expect(compare).toHaveCount(0);
  });

  // TC-SH-018 now checks the verdict tiles: the grade counts, sparkline and
  // eval stats are gone from the redesign.
  test('TC-SH-018 verdict and tiles show counts', async ({ page }) => {
    await openStationHealth(page);
    await expect(page.getByTestId('health-verdict')).toContainText(
      '1 of 3 stations met WMO standards',
    );
    await expect(page.getByTestId('health-verdict')).toContainText(
      'Not met: MZBZ, MKJP',
    );
    await expect(page.getByTestId('health-tile-rep')).toContainText('1 of 3 met');
    await expect(page.getByTestId('health-tile-conv')).toContainText('No errors');
    await expect(page.getByTestId('health-page')).not.toContainText(/\bGrade\b/);
  });
});
