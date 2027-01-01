/**
 * TC-UFB-083 — a run and the operator at the same time: edits, Stop, a lost
 * connection, and what History keeps.
 * [Corpus: tests TC-UFB-083] [Corpus: fr FR-085 FR-086 FR-111]
 */
import { configure, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { callsOf, installBatchApi, TBPB, TKPK, TTPP } from '@/test/batchApiFake';
import { jsonResponse, WORK_FIXTURES } from '@/test/workApiFake';
import { historyBackend } from '@/utils/historyBackend';
import { acknowledgeSiteTerms } from '@/utils/privacyPreferences';
import { getWorkState, resetWorkStore, setWorkState } from '@/utils/workStore';
import { ConvertPage } from './ConvertPage';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() },
}));

// The whole suite runs many files at once, so an answer can take longer.
configure({ asyncUtilTimeout: 5000 });

const TLPL = TTPP.replace('TTPP', 'TLPL');
const all = (...reports: string[]) => reports.join('\n');

/** Render the page with a text. */
function openWith(draft: string) {
  setWorkState({ draft });
  render(<ConvertPage isGuest onRequestLogin={vi.fn()} onNavigate={vi.fn()} />);
  return userEvent.setup();
}
const editor = () => screen.getByTestId('tac-editor');
const convertButton = () => screen.getByTestId('convert-button');
const rows = () =>
  screen
    .getAllByTestId('convert-row')
    .map(
      (row) => `${row.dataset.state} ${/T[A-Z]{3}/.exec(row.textContent ?? '')?.[0]}`,
    );
const savedTexts = async () => {
  const saved = await historyBackend(undefined).list();
  return saved.map((session) => session.manual_tac).sort();
};

/** Service whose answers to one report wait until they are let go. */
function holdDecodeOf(station: string) {
  let letGo: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    letGo = () => resolve();
  });
  const fetchMock = installBatchApi({
    decode: async (init) => {
      if (String(init?.body).includes(station)) {
        await Promise.race([
          held,
          new Promise((_, reject) => {
            init?.signal?.addEventListener('abort', () =>
              reject(new DOMException('Stopped', 'AbortError')),
            );
          }),
        ]);
      }
      return jsonResponse(WORK_FIXTURES.decodeGood);
    },
  });
  return { fetchMock, letGo: () => letGo() };
}
const decodesOf = (fetchMock: Parameters<typeof callsOf>[0], station: string) =>
  callsOf(fetchMock).filter((call) => call === `decode-tac ${station}`).length;

beforeEach(() => {
  localStorage.clear();
  acknowledgeSiteTerms();
  resetWorkStore();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AC23 AC33 History during a run', () => {
  it('keeps the whole text after Stop, and has only results after the last report', async () => {
    const { letGo } = holdDecodeOf('TBPB');
    const user = openWith(all(TTPP, TBPB, TKPK));
    await user.click(convertButton());
    await waitFor(() =>
      expect(rows()).toEqual(['converted TTPP', 'working TBPB', 'waiting TKPK']),
    );
    await user.click(screen.getByTestId('convert-stop'));
    await waitFor(() => expect(convertButton()).toHaveTextContent('Convert 2 left'));
    expect(await savedTexts()).toEqual([TTPP, all(TTPP, TBPB, TKPK)].sort());

    letGo();
    await user.click(convertButton());
    await waitFor(() =>
      expect(rows()).toEqual(['converted TTPP', 'converted TBPB', 'converted TKPK']),
    );
    await waitFor(async () =>
      expect(await savedTexts()).toEqual([TBPB, TKPK, TTPP].sort()),
    );
  });
});

describe('AC23 AC25 edits during a run', () => {
  it('keeps Stop, and does not send reports that are gone', async () => {
    const { fetchMock, letGo } = holdDecodeOf('TBPB');
    const user = openWith(all(TTPP, TBPB, TKPK));
    await user.click(convertButton());
    await waitFor(() => expect(decodesOf(fetchMock, 'TBPB')).toBe(1));
    fireEvent.change(editor(), { target: { value: TLPL } });
    expect(screen.getByTestId('convert-stop')).toBeInTheDocument();
    expect(screen.getByTestId('convert-status-strip')).toHaveTextContent('Converting');
    letGo();
    await waitFor(() =>
      expect(screen.queryByTestId('convert-stop')).not.toBeInTheDocument(),
    );
    expect(decodesOf(fetchMock, 'TKPK')).toBe(0);
    expect(convertButton()).toBeEnabled();
    expect(getWorkState().draft).toBe(TLPL);
  });

  it('follows a report that moves, and keeps each result with its text', async () => {
    const { letGo } = holdDecodeOf('TTPP');
    const user = openWith(all(TTPP, TBPB));
    await user.click(convertButton());
    await waitFor(() => expect(rows()).toEqual(['working TTPP', 'waiting TBPB']));
    fireEvent.change(editor(), { target: { value: all(TLPL, TTPP, TBPB) } });
    expect(rows()).toEqual(['idle TLPL', 'working TTPP', 'waiting TBPB']);
    letGo();
    await waitFor(() =>
      expect(rows()).toEqual(['idle TLPL', 'converted TTPP', 'converted TBPB']),
    );
    await user.click(convertButton());
    await waitFor(() =>
      expect(rows()).toEqual(['converted TLPL', 'converted TTPP', 'converted TBPB']),
    );
  });
});

it('AC25 keeps finished results when a report is put before them', async () => {
  installBatchApi();
  const user = openWith(all(TTPP, TBPB));
  await user.click(convertButton());
  await waitFor(() => expect(rows()).toEqual(['converted TTPP', 'converted TBPB']));
  fireEvent.change(editor(), { target: { value: all(TLPL, TTPP, TBPB) } });
  await user.click(convertButton());
  await waitFor(() =>
    expect(rows()).toEqual(['converted TLPL', 'converted TTPP', 'converted TBPB']),
  );
});

describe('AC24 the panel of a lost connection', () => {
  const loseAt = (station: string) =>
    installBatchApi({
      decode: async (init) => {
        if (String(init?.body).includes(station)) {
          throw new TypeError('Failed to fetch');
        }
        return jsonResponse(WORK_FIXTURES.decodeGood);
      },
    });

  it('closes when Try again has nothing left to do', async () => {
    loseAt('TBPB');
    const user = openWith(all(TTPP, TBPB));
    await user.click(convertButton());
    const retry = await screen.findByRole('button', { name: 'Try again' });
    fireEvent.change(editor(), { target: { value: TTPP } });
    await user.click(retry);
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    expect(rows()).toEqual(['converted TTPP']);
  });

  it('closes with New TAC', async () => {
    loseAt('TTPP');
    const user = openWith(TTPP);
    await user.click(convertButton());
    await screen.findByRole('button', { name: 'Try again' });
    await user.click(screen.getByTestId('convert-new-tac'));
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });
});

describe('AC27 a file that the service refuses to validate', () => {
  it('says so on its row and goes on with the next file', async () => {
    let count = 0;
    const fetchMock = installBatchApi({
      validate: async () => {
        count += 1;
        return count === 1
          ? jsonResponse(
              { code: 'too_large', message: 'The document is too large.' },
              413,
            )
          : jsonResponse(WORK_FIXTURES.validateGood);
      },
    });
    const user = openWith(all(TTPP, TBPB));
    await user.click(convertButton());
    await user.click(await screen.findByRole('button', { name: 'Validate 2' }));
    await waitFor(() =>
      expect(callsOf(fetchMock).filter((call) => call === 'validate')).toHaveLength(2),
    );
    await waitFor(() =>
      expect(screen.getAllByTestId('convert-row')[0]).toHaveTextContent(
        'The report is too large for the service.',
      ),
    );
    expect(screen.getAllByTestId('convert-row')[1]).not.toHaveTextContent('too large');
  });
});
