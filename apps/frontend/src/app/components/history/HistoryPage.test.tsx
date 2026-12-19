/**
 * History page: four groups, attention banner, search, open in Convert,
 * move to trash, restore, empty trash (confirmed), import, export, first
 * visit, signed-in sync line, History off and load failure.
 * [Corpus: fr FR-088 FR-089] [Corpus: ui-style §History] [Corpus: tests TC-UIR-223]
 */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse } from '@/test/workApiFake';
import { sampleReport, sampleSession } from '@/test/workSamples';
import * as api from '@/utils/api';
import { draftPayload, historyBackend, reportPayload } from '@/utils/historyBackend';
import {
  EXPORT_SCHEMA_ID,
  clearLocalWorkSessions,
  createLocalWorkSession,
  listLocalWorkSessions,
  resetLocalWorkSessionDbCache,
} from '@/utils/localWorkSessionStore';
import {
  clearPrivacyPreferences,
  savePrivacyPreferences,
} from '@/utils/privacyPreferences';
import { HistoryPage, type HistoryPageProps } from './HistoryPage';
import { importErrorMessage } from './historyTransfer';

const toasts = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  message: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: toasts }));

/** Render the page with spies. */
function renderPage(props: Partial<HistoryPageProps> = {}) {
  const callbacks = {
    onRequestLogin: vi.fn(),
    onOpenSession: vi.fn(),
    onNewConversion: vi.fn(),
    onOpenRule: vi.fn(),
  };
  render(<HistoryPage {...callbacks} {...props} />);
  return callbacks;
}

/** Three failed, one draft, one finished and one trashed report. */
async function seedHistory() {
  const backend = historyBackend(undefined);
  for (const station of ['TTPP', 'TBPB', 'TAPA']) {
    await createLocalWorkSession({
      ...draftPayload(`METAR ${station} 1118Z=`, 'METAR'),
      status: 'failed',
      issues: [
        {
          code: 'MISSING_OBS_TIME',
          message: 'METAR missing observation time',
          level: 'error',
        },
      ],
    });
  }
  await createLocalWorkSession(draftPayload('TAF TGPY 111700Z=', 'TAF'));
  await backend.save(
    reportPayload(sampleReport('done', { tac: 'METAR MKJP 111800Z=' })),
    null,
  );
  const gone = await createLocalWorkSession(
    draftPayload('METAR TNCM 111800Z=', 'METAR'),
  );
  await backend.trash(gone.id);
}

beforeEach(async () => {
  resetLocalWorkSessionDbCache();
  await clearLocalWorkSessions();
  clearPrivacyPreferences();
});

afterEach(() => {
  vi.unstubAllGlobals();
  toasts.success.mockClear();
  toasts.error.mockClear();
});

describe('History page', () => {
  it('shows the first visit with Convert, Import and Sign in to sync', async () => {
    const user = userEvent.setup();
    const { onNewConversion, onRequestLogin } = renderPage();
    const empty = await screen.findByTestId('history-empty');
    expect(empty).toHaveTextContent('No reports yet');
    expect(empty).toHaveTextContent(
      'Each report you convert is saved here on this device, with its notes and its IWXXM file.',
    );
    expect(screen.getByTestId('history-sub')).toHaveTextContent(
      'Saved on this device · Sign in to sync',
    );
    await user.click(within(empty).getByRole('button', { name: 'Convert a report' }));
    expect(onNewConversion).toHaveBeenCalled();
    await user.click(within(empty).getByRole('button', { name: 'Sign in to sync' }));
    expect(onRequestLogin).toHaveBeenCalledTimes(1);
    await user.click(
      within(screen.getByTestId('history-sub')).getByRole('button', {
        name: 'Sign in to sync',
      }),
    );
    expect(onRequestLogin).toHaveBeenCalledTimes(2);
    const input = screen.getByTestId('history-import-input') as HTMLInputElement;
    const click = vi.spyOn(input, 'click');
    await user.click(screen.getByTestId('history-empty-import'));
    expect(click).toHaveBeenCalled();
  });

  it('groups reports, shows the attention banner, opens and trashes rows', async () => {
    await seedHistory();
    const user = userEvent.setup();
    const { onOpenSession, onOpenRule } = renderPage();
    const banner = await screen.findByTestId('history-attention');
    expect(within(banner).getByRole('status')).toHaveTextContent(
      '3 reports need attention',
    );
    expect(screen.getByTestId('history-group-attn-toggle')).toHaveTextContent(
      '3Needs attention3 failed. Fix each one and convert again.',
    );
    expect(screen.getByTestId('history-group-prog-toggle')).toHaveTextContent(
      '1 saved, not converted yet.',
    );
    expect(screen.getByTestId('history-group-done-toggle')).toHaveTextContent(
      '1 report converted.',
    );
    expect(screen.getByTestId('history-group-trash-toggle')).toHaveTextContent(
      '1 report. Each is deleted 30 days after it moved here.',
    );

    await user.click(screen.getByTestId('history-open-latest'));
    expect(onOpenSession).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'failed' }),
    );

    await user.click(screen.getByTestId('history-group-attn-toggle'));
    const rows = within(screen.getByTestId('history-group-attn')).getAllByTestId(
      'history-row',
    );
    expect(rows).toHaveLength(3);
    await user.click(within(rows[0]!).getByRole('button', { expanded: false }));
    const detail = screen.getByTestId('history-row-detail');
    expect(detail).toHaveTextContent('First note to fix');
    await user.click(within(detail).getByRole('button', { name: 'MISSING_OBS_TIME' }));
    expect(onOpenRule).toHaveBeenCalledWith('MISSING_OBS_TIME');
    await user.click(within(detail).getByTestId('history-open'));
    expect(within(detail).getByTestId('history-open')).toHaveTextContent(
      'Open in Convert',
    );
    await user.click(within(detail).getByTestId('history-trash'));
    await waitFor(() =>
      expect(screen.getByTestId('history-group-trash-toggle')).toHaveTextContent(
        /^2Trash/,
      ),
    );
    expect(screen.getByTestId('history-attention')).toHaveTextContent(
      '2 reports need attention',
    );

    await user.click(screen.getByTestId('history-group-prog-toggle'));
    expect(screen.getByTestId('history-group-attn-toggle')).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    const draftRow = within(screen.getByTestId('history-group-prog')).getByTestId(
      'history-row',
    );
    expect(draftRow).toHaveTextContent('Not converted yet');
    await user.click(within(draftRow).getByRole('button'));
    expect(within(draftRow).getByTestId('history-open')).toHaveTextContent('Continue');
    await user.click(within(draftRow).getByRole('button', { expanded: true }));
    expect(screen.queryByTestId('history-row-detail')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('history-group-prog-toggle'));
    expect(screen.queryByTestId('history-row')).not.toBeInTheDocument();
  });

  it('restores from the trash and empties it after confirming', async () => {
    await seedHistory();
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByTestId('history-group-trash-toggle'));
    const trash = screen.getByTestId('history-group-trash');
    await user.click(within(trash).getByRole('button', { expanded: false }));
    expect(within(trash).getByTestId('history-row-detail')).toHaveTextContent(
      /Deleted for good on \d+ \w+ \d{4}/,
    );
    await user.click(within(trash).getByTestId('history-restore'));
    await waitFor(() =>
      expect(screen.getByTestId('history-group-trash-toggle')).toHaveTextContent(
        'Empty. Reports stay here for 30 days.',
      ),
    );
    expect(
      within(screen.getByTestId('history-group-trash')).getByText(
        'Nothing in the trash.',
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByTestId('history-group-done-toggle'));
    await user.click(
      within(screen.getByTestId('history-group-done')).getByRole('button', {
        expanded: false,
      }),
    );
    await user.click(screen.getByTestId('history-trash'));
    await user.click(screen.getByTestId('history-group-trash-toggle'));
    await user.click(await screen.findByTestId('history-empty-trash'));
    const confirm = screen.getByTestId('history-empty-trash-confirm');
    expect(confirm).toHaveTextContent(
      'Delete every report in the trash for good? This cannot be undone.',
    );
    await user.click(within(confirm).getByRole('button', { name: 'Keep' }));
    expect(screen.queryByTestId('history-empty-trash-confirm')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('history-empty-trash'));
    await user.click(screen.getByTestId('history-empty-trash-yes'));
    await waitFor(() =>
      expect(toasts.success).toHaveBeenCalledWith('Deleted 1 report for good'),
    );
    expect(
      (await listLocalWorkSessions({ include_deleted: true, limit: 50 })).items.every(
        (s) => !s.deleted_at,
      ),
    ).toBe(true);
  });

  it('searches by station, text, rule code or note and says when nothing matches', async () => {
    await seedHistory();
    const user = userEvent.setup();
    renderPage();
    await screen.findByTestId('history-attention');
    await user.type(screen.getByTestId('history-search'), 'tgpy');
    expect(screen.getByTestId('history-group-prog-toggle')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getAllByTestId('history-row')).toHaveLength(1);
    await user.clear(screen.getByTestId('history-search'));
    await user.type(screen.getByTestId('history-search'), 'zzzz');
    expect(screen.getByTestId('history-no-matches')).toHaveTextContent(
      'No reports match your search.',
    );
  });

  it('exports and imports a history file, and explains a bad file', async () => {
    await seedHistory();
    const save = vi.spyOn(api, 'downloadBlob').mockImplementation(() => undefined);
    const user = userEvent.setup();
    renderPage();
    await screen.findByTestId('history-attention');
    await user.click(screen.getByTestId('history-more'));
    expect(screen.getByTestId('history-more')).toHaveAttribute('aria-expanded', 'true');
    await user.click(screen.getByTestId('export-sessions'));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        expect.any(Blob),
        expect.stringMatching(/^tac-history-\d{8}\.json$/),
      ),
    );
    const exported = JSON.parse(await (save.mock.calls[0]![0] as Blob).text());
    expect(exported.schema).toBe(EXPORT_SCHEMA_ID);
    expect(exported.sessions).toHaveLength(6);

    const input = screen.getByTestId('history-import-input');
    await user.upload(
      input,
      new File([JSON.stringify(exported)], 'h.json', { type: 'application/json' }),
    );
    await waitFor(() =>
      expect(toasts.success).toHaveBeenCalledWith('Imported 6 reports'),
    );
    await waitFor(() =>
      expect(screen.getByTestId('history-attention')).toHaveTextContent(
        '6 reports need attention',
      ),
    );

    await user.upload(
      input,
      new File(['{oops'], 'bad.json', { type: 'application/json' }),
    );
    await waitFor(() =>
      expect(toasts.error).toHaveBeenCalledWith(
        expect.stringMatching(/not a history file/),
      ),
    );
    const big = new File(['{}'], 'big.json', { type: 'application/json' });
    Object.defineProperty(big, 'size', { value: 5 * 1024 * 1024 + 1 });
    await user.upload(input, big);
    await waitFor(() =>
      expect(toasts.error).toHaveBeenCalledWith('The file is larger than 5 MB.'),
    );
    await user.click(screen.getByTestId('history-import'));
    await user.click(screen.getByTestId('history-more'));
    expect(screen.queryByTestId('history-import')).not.toBeInTheDocument();
  });

  it('ignores an empty file pick', async () => {
    renderPage();
    await screen.findByTestId('history-empty');
    screen
      .getByTestId('history-import-input')
      .dispatchEvent(new Event('change', { bubbles: true }));
    expect(toasts.success).not.toHaveBeenCalledWith(expect.stringMatching(/Imported/));
  });

  it('explains import failures', () => {
    expect(importErrorMessage(new DOMException('full', 'QuotaExceededError'))).toMatch(
      /out of space/,
    );
    expect(importErrorMessage(new Error('Not a history file: sessions'))).toMatch(
      /not a history file/,
    );
    expect(importErrorMessage(new Error('boom'))).toBe(
      'Import failed. Nothing was added.',
    );
  });

  it('says History is off and still lists what is stored', async () => {
    await seedHistory();
    savePrivacyPreferences({ workHistoryLocal: false });
    renderPage();
    expect(await screen.findByTestId('history-off')).toHaveTextContent(
      'History is off on this device',
    );
    // The header no longer claims the reports are saved (ADV-FE-14).
    expect(screen.getByTestId('history-sub')).toHaveTextContent(
      'History is off on this device',
    );
    expect(screen.getByTestId('history-attention')).toBeInTheDocument();
  });

  it('says History could not load and tries again', async () => {
    const backendModule = await import('@/utils/historyBackend');
    const list = vi
      .fn()
      .mockRejectedValueOnce(new Error('idb blocked'))
      .mockResolvedValue([]);
    vi.spyOn(backendModule, 'historyBackend').mockReturnValue({
      ...backendModule.historyBackend(undefined),
      list,
    });
    const user = userEvent.setup();
    renderPage();
    const error = await screen.findByTestId('history-error');
    expect(error).toHaveTextContent('History could not be loaded. Try again.');
    expect(screen.getByTestId('history-sub')).toHaveTextContent(
      'History could not be loaded',
    );
    await user.click(within(error).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByTestId('history-empty')).toBeInTheDocument();
  });

  it('says a row action failed', async () => {
    await seedHistory();
    const backendModule = await import('@/utils/historyBackend');
    const real = backendModule.historyBackend(undefined);
    vi.spyOn(backendModule, 'historyBackend').mockReturnValue({
      ...real,
      trash: vi.fn().mockRejectedValue(new Error('x')),
    });
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByTestId('history-group-prog-toggle'));
    await user.click(
      within(screen.getByTestId('history-group-prog')).getByRole('button', {
        expanded: false,
      }),
    );
    await user.click(screen.getByTestId('history-trash'));
    await waitFor(() =>
      expect(toasts.error).toHaveBeenCalledWith(
        'History could not be loaded. Try again.',
      ),
    );
  });

  it('shows the sync line for a signed-in operator', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({
          items: [sampleSession({ status: 'finished', issues: [] })],
          total: 1,
          page: 1,
          limit: 100,
        }),
      ),
    );
    renderPage({ accessToken: 'jwt' });
    await waitFor(() =>
      expect(screen.getByTestId('history-sub')).toHaveTextContent(
        /^Synced to your account · \d\d:\d\d UTC$/,
      ),
    );
    expect(
      screen.queryByRole('button', { name: 'Sign in to sync' }),
    ).not.toBeInTheDocument();
  });

  it('shows the sync line while the account list loads', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => undefined)),
    );
    renderPage({ accessToken: 'jwt' });
    expect(screen.getByTestId('history-sub')).toHaveTextContent(
      /^Synced to your account · \d\d:\d\d UTC$/,
    );
  });

  it('opens a failed row that has no rule code', async () => {
    await createLocalWorkSession({
      ...draftPayload('METAR XXXX', 'METAR'),
      status: 'failed',
      errors: ['All conversions failed'],
    });
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByTestId('history-group-attn-toggle'));
    await user.click(
      within(screen.getByTestId('history-group-attn')).getByRole('button', {
        expanded: false,
      }),
    );
    expect(screen.getByTestId('history-row-detail')).not.toHaveTextContent(
      'First note to fix',
    );
  });

  it('offers no Sign in to sync on the empty page when signed in', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ items: [], total: 0, page: 1, limit: 100 })),
    );
    renderPage({ accessToken: 'jwt' });
    const empty = await screen.findByTestId('history-empty');
    expect(empty).not.toHaveTextContent('Used another device?');
  });
});
