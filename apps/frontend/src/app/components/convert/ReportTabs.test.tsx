/**
 * TC-UFB-075 — tab of each report: errors, add, remove, and the type.
 * [Corpus: tests TC-UFB-075] [Corpus: fr FR-111]
 */
import {
  act,
  configure,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BAD_CLOUD, installBatchApi, SIGMET_XX, TKPK, TTPP } from '@/test/batchApiFake';
import { acknowledgeSiteTerms } from '@/utils/privacyPreferences';
import { getWorkState, resetWorkStore, setWorkState } from '@/utils/workStore';
import { ConvertPage } from './ConvertPage';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() },
}));

// The whole suite runs many files at once, so an answer can take longer.
configure({ asyncUtilTimeout: 5000 });

/** Render the page with a text in the form. */
function openWith(draft: string, more: Parameters<typeof setWorkState>[0] = {}) {
  setWorkState({ draft, entryMode: 'form', ...more });
  render(<ConvertPage isGuest onRequestLogin={vi.fn()} onNavigate={vi.fn()} />);
  return userEvent.setup();
}
const tabs = () =>
  within(screen.getByRole('group', { name: 'Reports' })).getAllByRole('button');
const button = (name: string) => screen.getByRole('button', { name });
const draft = () => getWorkState().draft;

beforeEach(() => {
  localStorage.clear();
  acknowledgeSiteTerms();
  resetWorkStore();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AC21 tabs', () => {
  it('T23 each report has a tab with its number of errors', async () => {
    installBatchApi();
    const user = openWith([TTPP, BAD_CLOUD, TKPK].join('\n'));
    await waitFor(() =>
      expect(tabs().map((tab) => tab.textContent)).toEqual([
        'TTPP 12:00',
        'TBPB ✕ 1 to fix',
        'TKPK 12:00',
        '+ Add report',
      ]),
    );
    await user.click(tabs()[1] as HTMLElement);
    expect(tabs()[1]).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Cloud')).toHaveValue('FEW01');
    await user.type(screen.getByLabelText('Cloud'), '8');
    // Only this report has changed; the others keep every character.
    expect(draft()).toBe([TTPP, BAD_CLOUD.replace('FEW01', 'FEW018'), TKPK].join('\n'));
    await waitFor(() => expect(tabs()[1]).toHaveTextContent('TBPB 12:00'));
  });

  it('shows the time when the service has no answer', async () => {
    const fetchMock = installBatchApi({ lint: new TypeError('Failed to fetch') });
    openWith([TTPP, BAD_CLOUD].join('\n'));
    await waitFor(() => expect(fetchMock.mock.calls.length).toBeGreaterThan(2));
    await act(async () => undefined);
    expect(tabs()[1]).toHaveTextContent('TBPB 12:00');
  });

  it('Text has no tabs and shows every report', async () => {
    installBatchApi();
    const user = openWith([TTPP, TKPK].join('\n'));
    await user.click(tabs()[1] as HTMLElement);
    await user.click(button('Text'));
    expect(screen.queryByRole('group', { name: 'Reports' })).not.toBeInTheDocument();
    expect(screen.getByTestId('tac-editor')).toHaveValue(`${TTPP}\n${TKPK}`);
    await user.click(button('Form'));
    expect(tabs()[0]).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('AC21 add and remove', () => {
  it('a new report has the type and time of the one in use, and starts at the station', async () => {
    installBatchApi();
    const user = openWith(TTPP);
    await user.click(button('Add report'));
    expect(draft()).toBe(`${TTPP}\nMETAR 241200Z=`);
    expect(tabs()[1]).toHaveTextContent('New 12:00');
    expect(screen.getByLabelText('Station')).toHaveFocus();
    await user.keyboard('TBPB');
    expect(draft()).toBe(`${TTPP}\nMETAR TBPB 241200Z=`);
    await user.click(button('Remove TBPB'));
    expect(draft()).toBe(TTPP);
    expect(screen.queryByRole('group', { name: 'Reports' })).not.toBeInTheDocument();
  });

  it('results stay with their reports when one is removed', async () => {
    installBatchApi();
    const user = openWith([TTPP, BAD_CLOUD, TKPK].join('\n'));
    await user.click(screen.getByTestId('convert-button'));
    await waitFor(() => expect(screen.getAllByTestId('convert-row')).toHaveLength(3));
    await screen.findByTestId('convert-acc-validation');
    await user.click(tabs()[1] as HTMLElement);
    await user.click(button('Remove TBPB'));
    const rows = screen.getAllByTestId('convert-row');
    expect(rows.map((row) => row.getAttribute('data-state'))).toEqual([
      'converted',
      'converted',
    ]);
    expect(tabs()[0]).toHaveAttribute('aria-pressed', 'true');
  });

  it('a SIGMET stands alone', () => {
    installBatchApi();
    openWith(SIGMET_XX);
    expect(
      screen.queryByRole('button', { name: 'Add report' }),
    ).not.toBeInTheDocument();
  });

  it('no report is added or removed during a run', async () => {
    installBatchApi({ convert: () => new Promise(() => undefined) });
    const user = openWith([TTPP, TKPK].join('\n'));
    await user.click(screen.getByTestId('convert-button'));
    expect(button('+ Add report'.replace('+ ', ''))).toBeDisabled();
    expect(button('Remove TTPP')).toBeDisabled();
  });
});

describe('type and examples of one of several reports', () => {
  it('changes only that report, and offers only types that can stand together', async () => {
    installBatchApi();
    const user = openWith([TTPP, TKPK].join('\n'));
    const type = screen.getByRole('combobox', { name: 'Report type' });
    expect(
      within(type)
        .getAllByRole('option')
        .map((one) => one.textContent),
    ).toEqual(['METAR', 'SPECI', 'TAF']);
    await user.selectOptions(type, 'SPECI');
    expect(draft()).toBe(`${TTPP.replace('METAR', 'SPECI')}\n${TKPK}`);
    // With two types the tabs say which is which.
    expect(tabs()[0]).toHaveTextContent('TTPP SPECI 12:00');
    await user.selectOptions(type, 'TAF');
    expect(draft()).toBe(`TAF=\n${TKPK}`);
    await user.click(button('Undo'));
    expect(draft()).toBe(`${TTPP.replace('METAR', 'SPECI')}\n${TKPK}`);
    await user.selectOptions(screen.getByTestId('convert-examples'), 'TAF');
    expect(draft()).toMatch(/^TAF TTPP [^]*\nMETAR TKPK/);
  });
});
