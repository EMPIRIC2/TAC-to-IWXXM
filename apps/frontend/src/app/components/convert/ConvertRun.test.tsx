/**
 * TC-UFB-076 — several reports on Convert: one after another, Stop, lost
 * connection, rows, Fix, Validate, and Keep remarks.
 * [Corpus: tests TC-UFB-076] [Corpus: fr FR-085 FR-086 FR-111]
 */
import { configure, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  BAD_CLOUD,
  callsOf,
  installBatchApi,
  SIGMET_XX,
  TBPB,
  TKPK,
  TTPP,
} from '@/test/batchApiFake';
import { jsonResponse, sentBody, WORK_FIXTURES } from '@/test/workApiFake';
import * as api from '@/utils/api';
import { acknowledgeSiteTerms } from '@/utils/privacyPreferences';
import { getWorkState, resetWorkStore, setWorkState } from '@/utils/workStore';
import { ConvertPage } from './ConvertPage';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() },
}));

// The whole suite runs many files at once, so an answer can take longer.
configure({ asyncUtilTimeout: 5000 });

/** Render the page with a text. */
function openWith(draft: string, more: Parameters<typeof setWorkState>[0] = {}) {
  setWorkState({ draft, ...more });
  const onNavigate = vi.fn();
  const view = render(
    <ConvertPage isGuest onRequestLogin={vi.fn()} onNavigate={onNavigate} />,
  );
  return { user: userEvent.setup(), onNavigate, ...view };
}
const tab = (name: RegExp) =>
  within(screen.getByRole('group', { name: 'Reports' })).getByRole('button', { name });
const rows = () => screen.getAllByTestId('convert-row');
const states = () => rows().map((row) => row.getAttribute('data-state'));
const strip = () => screen.getByTestId('convert-status-strip');
const convertButton = () => screen.getByTestId('convert-button');

beforeEach(() => {
  localStorage.clear();
  acknowledgeSiteTerms();
  resetWorkStore();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AC22 AC25 T24 several reports', () => {
  it('converts one after another, and a wrong one does not stop the next', async () => {
    const fetchMock = installBatchApi();
    const { user } = openWith([TTPP, BAD_CLOUD, TKPK].join('\n'));
    expect(convertButton()).toHaveTextContent('Convert 3 reports');
    await user.click(convertButton());
    await waitFor(() => expect(states()).toEqual(['converted', 'failed', 'converted']));
    const calls = ['TTPP', 'TBPB', 'TKPK'].flatMap((name) => [
      `decode-tac ${name}`,
      `lint-tac ${name}`,
      `convert ${name}`,
    ]);
    expect(callsOf(fetchMock)).toEqual(calls);
    expect(strip()).toHaveTextContent('2 of 3 converted. 1 needs fixing');
    expect(rows().map((row) => row.textContent)).toEqual([
      '✓ ConvertedTTPP METAR 12:00See breakdown',
      '✕ Not convertedTBPB METAR 12:00Cloud base needs 3 digits. Write the height as three digits.Fix',
      '✓ ConvertedTKPK METAR 12:00See breakdown',
    ]);
    expect(convertButton()).toHaveTextContent('Convert 1 left');
  });

  it('T29 validates each converted report in turn, then gives a ZIP file', async () => {
    const save = vi.spyOn(api, 'downloadBlob').mockImplementation(() => undefined);
    const fetchMock = installBatchApi();
    const { user, onNavigate } = openWith([TTPP, BAD_CLOUD, TKPK].join('\n'));
    await user.click(convertButton());
    await user.click(await screen.findByRole('button', { name: 'Validate 2' }));
    await waitFor(() => expect(strip()).toHaveTextContent('2 of 3 passed and ready'));
    expect(callsOf(fetchMock).filter((call) => call === 'validate')).toHaveLength(2);
    expect(screen.getByTestId('convert-acc-validation')).toHaveTextContent('5/5');
    await user.click(screen.getByRole('button', { name: 'Download all as ZIP' }));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        expect.any(Blob),
        expect.stringMatching(/\.zip$/),
      ),
    );
    await user.click(screen.getByRole('button', { name: 'See breakdown, TKPK' }));
    expect(onNavigate).toHaveBeenLastCalledWith('breakdown');
    const { activeId, runIds } = getWorkState();
    expect(activeId).toBe(runIds[2]);
    await user.click(screen.getByTestId('convert-review-results'));
    expect(onNavigate).toHaveBeenLastCalledWith('results');
    expect(getWorkState().activeId).toBe(runIds[0]);
  });

  it('says which file failed validation', async () => {
    let count = 0;
    installBatchApi({
      validate: async () => {
        count += 1;
        return jsonResponse(
          count === 1 ? WORK_FIXTURES.validateGood : WORK_FIXTURES.validateBad,
        );
      },
    });
    const { user } = openWith([TTPP, TKPK].join('\n'));
    await user.click(convertButton());
    await user.click(await screen.findByRole('button', { name: 'Validate 2' }));
    await waitFor(() => expect(strip()).toHaveTextContent('1 of 2 failed validation'));
    expect(screen.getByTestId('convert-validation-messages')).toHaveTextContent(
      /^METARTKP_2: /,
    );
    // The first file has passed, so only the other one is checked again.
    expect(
      await screen.findByRole('button', { name: 'Validate IWXXM' }),
    ).toBeInTheDocument();
  });
});

describe('one report', () => {
  it('opens its breakdown', async () => {
    installBatchApi();
    const { user, onNavigate } = openWith(TTPP);
    await user.click(convertButton());
    await user.click(
      await screen.findByRole('button', { name: 'See breakdown, TTPP' }),
    );
    expect(onNavigate).toHaveBeenCalledWith('breakdown');
  });

  it('a report without a station has its type as its name', async () => {
    installBatchApi();
    const { user } = openWith('METAR 241200Z 10012KT=');
    await user.click(convertButton());
    expect(await screen.findByTestId('convert-row')).toHaveTextContent('METAR 12:00');
  });
});

describe('AC23 AC24 a run that ends early', () => {
  it('T25 Stop keeps the finished report', async () => {
    installBatchApi({
      convert: (init) => {
        const { tac } = JSON.parse(String(init?.body)) as { tac: string };
        if (tac.includes('TTPP')) {
          return Promise.resolve(jsonResponse(WORK_FIXTURES.convertGood));
        }
        return new Promise((_, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError')),
          );
        });
      },
    });
    const { user } = openWith([TTPP, TBPB, TKPK].join('\n'));
    await user.click(convertButton());
    await waitFor(() => expect(states()).toEqual(['converted', 'working', 'waiting']));
    expect(strip()).toHaveTextContent('Converting report 2 of 3');
    expect(rows()[2]).toHaveTextContent('Waiting');
    expect(convertButton()).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByTestId('convert-stop'));
    await waitFor(() => expect(states()).toEqual(['converted', 'idle', 'idle']));
    expect(rows()[1]).toHaveTextContent('Not started');
    expect(convertButton()).toHaveTextContent('Convert 2 left');
  });

  it('T26 Try again goes on at the report that had no connection', async () => {
    let isOnline = false;
    const fetchMock = installBatchApi({
      decode: async (init) => {
        const { tac } = JSON.parse(String(init?.body)) as { tac: string };
        if (tac.includes('TBPB') && !isOnline) {
          throw new TypeError('Failed to fetch');
        }
        return jsonResponse(WORK_FIXTURES.decodeGood);
      },
    });
    const { user } = openWith([TTPP, TBPB, TKPK].join('\n'));
    await user.click(convertButton());
    expect(await screen.findByTestId('convert-offline')).toHaveTextContent(
      'Try again continues with the ones left',
    );
    expect(states()).toEqual(['converted', 'idle', 'idle']);
    isOnline = true;
    const before = fetchMock.mock.calls.length;
    await user.click(screen.getByTestId('convert-try-again'));
    await waitFor(() =>
      expect(states()).toEqual(['converted', 'converted', 'converted']),
    );
    expect(callsOf(fetchMock)[before]).toBe('decode-tac TBPB');
    expect(fetchMock.mock.calls).toHaveLength(before + 6);
    // Opposite state: the panel about the connection is gone.
    expect(screen.queryByTestId('convert-offline')).not.toBeInTheDocument();
  });

  it('Try again after a Validate without connection validates only', async () => {
    let isOnline = false;
    const fetchMock = installBatchApi({
      validate: async () => {
        if (!isOnline) {
          throw new TypeError('Failed to fetch');
        }
        return jsonResponse(WORK_FIXTURES.validateGood);
      },
    });
    const { user } = openWith(TTPP);
    await user.click(convertButton());
    await user.click(await screen.findByTestId('validate-iwxxm-report'));
    await screen.findByTestId('convert-offline');
    isOnline = true;
    await user.click(screen.getByTestId('convert-try-again'));
    await waitFor(() => expect(strip()).toHaveTextContent('Passed'));
    expect(
      callsOf(fetchMock).filter((call) => call.startsWith('convert')),
    ).toHaveLength(1);
  });

  it('a refused report fails alone', async () => {
    installBatchApi({
      convert: async (init) =>
        String(init?.body).includes('TTPP')
          ? jsonResponse({ message: 'Not a report' }, 422)
          : jsonResponse(WORK_FIXTURES.convertGood),
    });
    const { user } = openWith([TTPP, TKPK].join('\n'));
    await user.click(convertButton());
    await waitFor(() => expect(states()).toEqual(['failed', 'converted']));
    expect(rows()[0]).toHaveTextContent('Not a report');
    // Without a place, Fix opens the form of that report.
    await user.click(screen.getByRole('button', { name: 'Fix TTPP' }));
    expect(screen.getByTestId('report-form')).toBeInTheDocument();
  });

  it('too many requests stop the run with a message, and the rest can go on', async () => {
    installBatchApi({
      convert: async (init) =>
        String(init?.body).includes('TTPP')
          ? jsonResponse(WORK_FIXTURES.convertGood)
          : jsonResponse({ message: 'Too many requests' }, 429),
    });
    const { user } = openWith([TTPP, TKPK].join('\n'));
    await user.click(convertButton());
    expect(await screen.findByTestId('convert-service-error')).toHaveTextContent(
      'Too many requests',
    );
    expect(states()).toEqual(['converted', 'idle']);
    expect(convertButton()).toHaveTextContent('Convert 1 left');
  });
});

describe('AC25 AC43 parts that are not in the file', () => {
  it('T27 names the part and offers both ways', async () => {
    installBatchApi();
    const { user } = openWith(SIGMET_XX);
    await user.click(convertButton());
    const row = await screen.findByTestId('convert-row');
    expect(row).toHaveTextContent('Converted, 1 part left out');
    expect(row).toHaveTextContent('Not in the file: XX');
    expect(
      within(row).getByRole('button', { name: 'See breakdown, TTZP' }),
    ).toBeVisible();
    await user.click(within(row).getByRole('button', { name: 'Fix TTZP' }));
    await waitFor(() => expect(document.activeElement).toHaveValue('XX TS'));
  });

  it('T47 says when the file holds only the text', async () => {
    installBatchApi();
    const { user } = openWith(SIGMET_XX.replace('XX TS', 'XXX TURB'));
    await user.click(convertButton());
    const row = await screen.findByTestId('convert-row');
    expect(row).toHaveTextContent('Converted, but the file holds only your TAC text');
    expect(row).not.toHaveTextContent('part left out');
    expect(within(row).getByRole('button', { name: 'Fix TTZP' })).toBeVisible();
    expect(
      within(row).getByRole('button', { name: 'See breakdown, TTZP' }),
    ).toBeVisible();
  });
});

describe('AC26 Fix', () => {
  it('T28 opens the form of that report at the wrong group', async () => {
    installBatchApi();
    const { user } = openWith([TTPP, BAD_CLOUD].join('\n'));
    await user.click(convertButton());
    await user.click(await screen.findByRole('button', { name: 'Fix TBPB' }));
    expect(screen.getByRole('button', { name: 'Form' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const cloud = screen.getByLabelText('Cloud');
    await waitFor(() => expect(cloud).toHaveFocus());
    expect(cloud).toHaveValue('FEW01');
    await user.type(cloud, '8');
    // The report has changed, so its old result does not count.
    await waitFor(() => expect(states()).toEqual(['converted', 'changed']));
    expect(rows()[1]).toHaveTextContent('Convert again to update it');
    await user.click(convertButton());
    await waitFor(() => expect(states()).toEqual(['converted', 'converted']));
    expect(strip()).toHaveTextContent('All 2 converted');
  });

  it('stays in Guided', async () => {
    installBatchApi();
    const { user } = openWith(BAD_CLOUD, { entryMode: 'guided' });
    await user.click(convertButton());
    await user.click(await screen.findByRole('button', { name: 'Fix TBPB' }));
    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Cloud' })).toHaveFocus(),
    );
  });

  it('selects the group in the text when it has no field', async () => {
    installBatchApi();
    const draft = `${TTPP}\n${TKPK.replace('METAR', 'METAR XX')}`;
    const { user } = openWith(draft);
    await user.click(convertButton());
    await user.click(await screen.findByRole('button', { name: /^Fix/ }));
    const editor = screen.getByTestId<HTMLTextAreaElement>('tac-editor');
    expect(editor).toHaveFocus();
    const { selectionStart, selectionEnd } = editor;
    expect(draft.slice(selectionStart, selectionEnd)).toBe('XX');
  });
});

describe('AC33 AC35 kept choices', () => {
  it('T36 keeps the text, the report and the way after a reload', async () => {
    installBatchApi();
    const { user, unmount } = openWith([TTPP, TBPB, TKPK].join('\n'));
    await user.click(screen.getByRole('button', { name: 'Guided' }));
    await user.click(tab(/^TBPB/));
    unmount();
    const { readStored } = await import('@/utils/workStore');
    const kept = readStored();
    resetWorkStore();
    openWith(kept.draft, kept);
    expect(screen.getByRole('button', { name: 'Guided' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(tab(/^TBPB/)).toHaveAttribute('aria-pressed', 'true');
  });

  it('T38 remarks are kept until the operator says no', async () => {
    const fetchMock = installBatchApi();
    const remarks = TTPP.replace('=', ' RMK WR//=');
    const { user, unmount } = openWith(remarks);
    await user.click(convertButton());
    await waitFor(() => expect(states()).toEqual(['converted']));
    expect(sentBody(fetchMock, 2)).toMatchObject({ keep_remarks: true });
    await user.click(screen.getByTestId('convert-settings-cog'));
    const box = screen.getByRole('checkbox', { name: /^Keep remarks/ });
    expect(box).toBeChecked();
    await user.click(box);
    await user.click(screen.getByTestId('convert-options-done'));
    // The file was made with the remarks, so it is out of date.
    expect(states()).toEqual(['changed']);
    unmount();
    const again = openWith(remarks);
    await again.user.click(convertButton());
    await waitFor(() => expect(states()).toEqual(['converted']));
    expect(sentBody(fetchMock, 5)).toMatchObject({ keep_remarks: false });
  });
});

describe('NFR-007 rate limit of a signed-in user', () => {
  it.each([
    ['jwt', 'Bearer jwt'],
    [undefined, undefined],
  ])('token %s: the checks and the run send %s', async (accessToken, sent) => {
    const fetchMock = installBatchApi();
    setWorkState({ draft: [TTPP, TKPK].join('\n') });
    render(
      <ConvertPage
        isGuest={accessToken === undefined}
        accessToken={accessToken}
        onRequestLogin={vi.fn()}
        onNavigate={vi.fn()}
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Form' }));
    const callsTo = (paths: RegExp) =>
      fetchMock.mock.calls.filter(([url]) => paths.test(String(url)));
    // One for the form and one for each tab.
    await waitFor(() => expect(callsTo(/\/lint-tac$/)).toHaveLength(3));
    await user.click(convertButton());
    await waitFor(() => expect(states()).toEqual(['converted', 'converted']));
    const reportCalls = callsTo(/\/(decode-tac|lint-tac|convert)$/);
    expect(reportCalls).toHaveLength(10);
    for (const [, init] of reportCalls) {
      expect(new Headers(init?.headers).get('Authorization') ?? undefined).toBe(sent);
    }
  });
});
