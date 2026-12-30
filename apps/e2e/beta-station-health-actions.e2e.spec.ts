/**
 * Beta Station health page (`/station-health`), actions, end to end against
 * the real local API: CSV export, audit report, Needs action, incidents and
 * the incident log, expected schedules, and definitions. Tests that write
 * (incidents, schedules) clean up through the API.
 *
 * [Corpus: ui-style] [Corpus: api] [Corpus: fr FR-090..FR-097]
 * [Corpus: tech-spec TR-13..TR-16] [Corpus: product §F39] [Corpus: tests]
 */
import { randomUUID } from 'node:crypto';

import { expect, test } from '@playwright/test';

import {
  BAD,
  downloadText,
  fetchOverview,
  lowTafTimeliness,
  openHealth,
  openNeedsAction,
  parseCsv,
  rowCodes,
} from './beta-station-health-helpers';
import { betaApi, betaAuthAvailable, signInBeta } from './playwright-beta-auth';

test.describe('Beta Station health', () => {
  // The 30-day overview and the date inputs are slow on a busy dev machine.
  test.describe.configure({ timeout: 120_000 });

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
    // Opposite state: the error showed while no measure was ticked.
    await expect(page.getByTestId('health-audit-measure-error')).toHaveCount(0);
    for (const key of ['metrics', 'below_target', 'incidents', 'definitions']) {
      await page.getByTestId(`health-audit-include-${key}`).uncheck();
    }
    await expect(page.getByTestId('health-audit-include-error')).toHaveText(
      'Choose at least one part to include.',
    );
    await expect(page.getByTestId('health-audit-generate')).toBeDisabled();

    await page.keyboard.press('Escape');
    // Opposite state: the drawer was visible until Escape.
    await expect(drawer).toHaveCount(0);
    await expect(opener).toBeFocused();
  });

  test('TC-BETA-HEALTH-013 Needs action lists the lowest TAF timeliness and View TAFs opens the feed', async ({
    page,
    request,
  }) => {
    await openHealth(page);
    const low = await lowTafTimeliness(request);
    await openNeedsAction(page);
    const row = page.getByTestId(`health-act-below-${low.icao}-taf_timeliness`);
    await expect(row).toBeVisible();
    await expect(row).toContainText(
      `${low.icao} · TAF timeliness ${Math.round(low.pct * 10) / 10}%`,
    );
    await expect(row).toContainText('Below target');
    await page.getByTestId(`health-act-feed-${low.icao}-taf_timeliness`).click();
    await expect(page).toHaveURL(
      new RegExp(`/live-feed\\?station=${low.icao}&product=TAF$`),
    );
  });

  test('TC-BETA-HEALTH-014 signed out: Open incident and Set schedules are locked', async ({
    page,
    request,
  }) => {
    await openHealth(page);
    const low = await lowTafTimeliness(request);
    await openNeedsAction(page);
    await page.getByTestId(`health-act-incident-${low.icao}-taf_timeliness`).click();
    await expect(page.getByTestId('health-incident-lock')).toBeVisible();
    await expect(page.getByTestId('health-incident-lock')).toContainText(
      'Sign in to open an incident',
    );
    // Opposite state: signed in, TC-BETA-HEALTH-015 uses this button.
    await expect(page.getByTestId('health-inc-submit')).toHaveCount(0);
    await expect(page.getByTestId('health-incident')).toBeVisible();
    await page.getByTestId('health-incident-close').click();
    // Opposite state: the drawer was visible until Close.
    await expect(page.getByTestId('health-incident')).toHaveCount(0);

    await page.getByTestId('health-act-set-schedules').click();
    await expect(page.getByTestId('health-schedules-lock')).toContainText(
      'Sign in to set schedules',
    );
    // Opposite state: signed in, TC-BETA-HEALTH-016 uses this button.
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
      // Opposite state: the owner used this Edit button above.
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
      // Opposite state: the valid save below shows this message.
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
      // Opposite state: the item was listed after the save above.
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
      'Schematron in monitoring is set by the service operator, not on this page.',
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
