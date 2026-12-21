/**
 * Convert drawers and inputs: Report options (type, upload, file name, Keep
 * remarks, Multiple reports, where drafts go), Recent work, draft autosave,
 * and a report handed over from Live map or History.
 * [Corpus: fr FR-085 FR-088] [Corpus: ui-style §Convert] [Corpus: tests TC-UIR-221]
 */
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DRAFT_SAVE_DELAY_MS } from '@/hooks/useConvertDraft';
import { GOOD_METAR, installWorkApi, jsonResponse } from '@/test/workApiFake';
import { sampleSession } from '@/test/workSamples';
import { draftPayload, historyBackend, reportPayload } from '@/utils/historyBackend';
import {
  clearLocalWorkSessions,
  createLocalWorkSession,
  listLocalWorkSessions,
  resetLocalWorkSessionDbCache,
} from '@/utils/localWorkSessionStore';
import { getWorkState, resetWorkStore } from '@/utils/workStore';
import { sampleReport } from '@/test/workSamples';
import { ConvertPage, type ConvertPageProps } from './ConvertPage';

const toasts = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  message: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: toasts }));

/** Render the page with spies for its callbacks. */
function renderPage(props: Partial<ConvertPageProps> = {}) {
  const callbacks = {
    onRequestLogin: vi.fn(),
    onOpenRule: vi.fn(),
    onNavigate: vi.fn(),
    onPendingTacConsumed: vi.fn(),
  };
  const view = render(<ConvertPage isGuest {...callbacks} {...props} />);
  return { ...callbacks, ...view };
}

beforeEach(async () => {
  resetWorkStore();
  resetLocalWorkSessionDbCache();
  await clearLocalWorkSessions();
});

afterEach(() => {
  vi.unstubAllGlobals();
  toasts.success.mockClear();
  toasts.error.mockClear();
  toasts.message.mockClear();
  vi.useRealTimers();
});

describe('Report options drawer', () => {
  it('sets the type, file name, Keep remarks and sign-in, then closes', async () => {
    const fetchMock = installWorkApi();
    const user = userEvent.setup();
    const { onRequestLogin } = renderPage();
    await user.click(screen.getByTestId('tac-editor'));
    await user.paste(GOOD_METAR);
    await user.click(screen.getByTestId('convert-settings-cog'));
    const drawer = screen.getByRole('dialog', { name: 'Report options' });
    expect(within(drawer).getByTestId('product-type-select')).toHaveDisplayValue(
      'Auto-detect (now: METAR)',
    );
    await user.selectOptions(
      within(drawer).getByTestId('product-type-select'),
      'SPECI',
    );
    expect(screen.getByTestId('convert-detected-type')).toHaveTextContent(
      'SPECI detected',
    );
    expect(within(drawer).getByText('Saves as METARTTP.xml')).toBeInTheDocument();
    await user.type(within(drawer).getByTestId('output-filename-input'), 'MYFILE');
    expect(within(drawer).getByText('Saves as MYFILE.xml')).toBeInTheDocument();
    await user.click(within(drawer).getByTestId('keep-remarks-toggle'));
    expect(within(drawer).getByText('Drafts stay on this device')).toBeInTheDocument();
    await user.click(within(drawer).getByTestId('convert-sign-in'));
    expect(onRequestLogin).toHaveBeenCalled();
    await user.click(within(drawer).getByTestId('convert-options-done'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('convert-button'));
    await screen.findByTestId('convert-result');
    const form = fetchMock.mock.calls[2]![1]!.body as FormData;
    expect(form.get('product')).toBe('SPECI');
    expect(form.get('include_national_remarks')).toBe('false');
    expect(getWorkState().reports[0]!.outputName).toBe('MYFILE');
  });

  it('closes on Escape and with the close button', async () => {
    installWorkApi();
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId('convert-settings-cog'));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('convert-settings-cog'));
    await user.click(screen.getByTestId('convert-options-close'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('says drafts go to the account when signed in', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ items: [], total: 0, page: 1, limit: 100 })),
    );
    const user = userEvent.setup();
    renderPage({ isGuest: false, accessToken: 'jwt' });
    await user.click(screen.getByTestId('convert-settings-cog'));
    expect(screen.getByText('Drafts are saved to your account')).toBeInTheDocument();
    expect(screen.queryByTestId('convert-sign-in')).not.toBeInTheDocument();
  });

  it('uploads a TAC file into the editor and an IWXXM file to validate', async () => {
    installWorkApi();
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId('convert-settings-cog'));
    await user.upload(
      screen.getByTestId('convert-file-input'),
      new File(['TAF TTPP 111700Z 1118/1218 09012KT='], 'taf.txt'),
    );
    await waitFor(() =>
      expect(screen.getByTestId('tac-editor')).toHaveValue(
        'TAF TTPP 111700Z 1118/1218 09012KT=',
      ),
    );
    await user.upload(
      screen.getByTestId('convert-file-input'),
      new File(
        [
          '<?xml version="1.0"?><iwxxm:TAF xmlns:iwxxm="http://icao.int/iwxxm/2025-2"/>',
        ],
        'taf.xml',
      ),
    );
    await waitFor(() => expect(getWorkState().reports[0]?.source).toBe('taf.xml'));
    expect(getWorkState().reports[0]!.product).toBe('TAF');
    await user.upload(
      screen.getByTestId('convert-file-input'),
      new File(['  '], 'empty.txt'),
    );
    expect(await screen.findByTestId('convert-upload-error')).toHaveTextContent(
      'The file is empty.',
    );
    await user.click(screen.getByTestId('convert-options-done'));
    expect(screen.getByTestId('convert-result')).toBeInTheDocument();
    await user.click(screen.getByTestId('convert-acc-files'));
    expect(screen.getByTestId('convert-files')).toHaveTextContent('taf.xml → taf.xml');
    installWorkApi({
      validate: {
        body: {
          is_valid: true,
          layers_passed: [],
          segments: [{ start: 0, end: 0, code: 'TTPP', explanation: 'Aerodrome' }],
        },
      },
    });
    await user.click(screen.getByTestId('validate-iwxxm-report'));
    await waitFor(() =>
      expect(getWorkState().reports[0]!.groups[0]?.words).toBe('Aerodrome'),
    );
  });

  it('takes a dropped file and shows the drop target', async () => {
    installWorkApi();
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId('convert-settings-cog'));
    const zone = screen.getByTestId('convert-drop-zone');
    const file = new File(['METAR TBPB 111800Z='], 'm.metar');
    const dataTransfer = { files: [file] };
    zone.dispatchEvent(
      Object.assign(new Event('dragover', { bubbles: true, cancelable: true }), {
        dataTransfer,
      }),
    );
    await waitFor(() => expect(zone).toHaveAttribute('data-over', 'true'));
    zone.dispatchEvent(
      Object.assign(new Event('dragleave', { bubbles: true }), { dataTransfer }),
    );
    await waitFor(() => expect(zone).toHaveAttribute('data-over', 'false'));
    zone.dispatchEvent(
      Object.assign(new Event('drop', { bubbles: true, cancelable: true }), {
        dataTransfer: { files: [] },
      }),
    );
    zone.dispatchEvent(
      Object.assign(new Event('drop', { bubbles: true, cancelable: true }), {
        dataTransfer,
      }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('tac-editor')).toHaveValue('METAR TBPB 111800Z='),
    );
  });

  it('converts each report when Multiple reports is on', async () => {
    installWorkApi();
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId('convert-settings-cog'));
    await user.click(screen.getByTestId('multiple-reports-toggle'));
    await user.click(screen.getByTestId('convert-options-done'));
    await user.click(screen.getByTestId('tac-editor'));
    await user.paste('METAR TTPP 111800Z 09012KT=\nMETAR TBPB 111800Z 10010KT=');
    await user.click(screen.getByTestId('convert-button'));
    await waitFor(() => expect(getWorkState().reports).toHaveLength(2));
    expect(getWorkState().reports.map((r) => r.outputName)).toEqual([
      'METARTBP_2',
      'METARTTP_1',
    ]);
    await waitFor(async () =>
      expect((await listLocalWorkSessions({ limit: 50 })).items).toHaveLength(2),
    );
  });

  it('shows the report count while converting several', async () => {
    let release: () => void = () => undefined;
    const { WORK_FIXTURES } = await import('@/test/workApiFake');
    installWorkApi({
      convert: () =>
        new Promise<Response>((resolve) => {
          release = () => resolve(jsonResponse(WORK_FIXTURES.convertGood));
        }),
    });
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId('convert-settings-cog'));
    await user.click(screen.getByTestId('multiple-reports-toggle'));
    await user.click(screen.getByTestId('convert-options-done'));
    await user.click(screen.getByTestId('tac-editor'));
    await user.paste('METAR TTPP 111800Z=\nMETAR TBPB 111800Z=');
    await user.click(screen.getByTestId('convert-button'));
    expect(await screen.findByText(/Report 1 of 2 · Step 3 of 3/)).toBeInTheDocument();
    // A second Convert while one runs does nothing.
    await user.click(screen.getByTestId('convert-button'));
    release();
    expect(await screen.findByText(/Report 2 of 2 · Step 3 of 3/)).toBeInTheDocument();
    release();
    await screen.findByTestId('convert-result');
  });
});

describe('Recent work drawer', () => {
  it('lists recent History items with status and opens one or History', async () => {
    installWorkApi();
    const backend = historyBackend(undefined);
    await backend.save(reportPayload(sampleReport('a')), null);
    await createLocalWorkSession(draftPayload('METAR TBPB 111800Z=', 'METAR'));
    const trashed = await createLocalWorkSession(draftPayload('METAR GONE=', 'METAR'));
    await backend.trash(trashed.id);
    await createLocalWorkSession({ ...draftPayload('?', 'METAR'), status: 'failed' });
    const user = userEvent.setup();
    const { onNavigate } = renderPage();
    await waitFor(() =>
      expect(screen.getByTestId('convert-open-recent')).toHaveTextContent('Recent (3)'),
    );
    await user.click(screen.getByTestId('convert-open-recent'));
    const drawer = screen.getByRole('dialog', { name: 'Recent work' });
    const items = within(drawer).getAllByTestId('convert-recent-item');
    expect(items.map((item) => item.textContent)).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^TAC · .*Failed$/),
        expect.stringMatching(/TBPB.*In progress$/),
        expect.stringMatching(/TTPP.*Finished$/),
      ]),
    );
    await user.click(items.find((item) => item.textContent?.includes('TBPB'))!);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('tac-editor')).toHaveValue('METAR TBPB 111800Z=');
    expect(getWorkState().draftSessionId).not.toBeNull();
    await user.click(screen.getByTestId('convert-open-recent'));
    await user.click(
      within(screen.getByRole('dialog'))
        .getAllByTestId('convert-recent-item')
        .find((i) => i.textContent?.includes('TTPP'))!,
    );
    expect(getWorkState().draftSessionId).toBeNull();
    await user.click(screen.getByTestId('convert-open-recent'));
    await user.click(screen.getByTestId('convert-open-history'));
    expect(onNavigate).toHaveBeenCalledWith('history');
  });

  it('opening a finished item saves no draft copy until the text is edited', async () => {
    installWorkApi();
    await historyBackend(undefined).save(reportPayload(sampleReport('a')), null);
    const user = userEvent.setup();
    renderPage();
    await waitFor(() =>
      expect(screen.getByTestId('convert-open-recent')).toHaveTextContent('Recent (1)'),
    );
    await user.click(screen.getByTestId('convert-open-recent'));
    await user.click(
      within(screen.getByRole('dialog')).getByTestId('convert-recent-item'),
    );
    await new Promise((resolve) => setTimeout(resolve, DRAFT_SAVE_DELAY_MS + 200));
    expect((await listLocalWorkSessions()).items).toHaveLength(1);
    expect(getWorkState().draftSessionId).toBeNull();
    await user.type(screen.getByTestId('tac-editor'), ' ');
    await waitFor(() => expect(getWorkState().draftSessionId).not.toBeNull(), {
      timeout: DRAFT_SAVE_DELAY_MS + 1000,
    });
    expect((await listLocalWorkSessions()).items).toHaveLength(2);
  });

  it('closes Recent work with its close button', async () => {
    installWorkApi();
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId('convert-open-recent'));
    await user.click(screen.getByTestId('convert-recent-close'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('says when there is no recent work', async () => {
    installWorkApi();
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId('convert-open-recent'));
    expect(screen.getByText('No recent work yet.')).toBeInTheDocument();
  });
});

describe('Draft and hand-over', () => {
  it('saves the draft to History after typing stops, once', async () => {
    installWorkApi();
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId('tac-editor'));
    await user.paste('METAR TTPP');
    await user.paste(' 111800Z=');
    await waitFor(
      async () => {
        const items = (await listLocalWorkSessions({ limit: 10 })).items;
        expect(items).toHaveLength(1);
        expect(items[0]!.manual_tac).toBe('METAR TTPP 111800Z=');
        expect(items[0]!.status).toBe('draft');
      },
      { timeout: DRAFT_SAVE_DELAY_MS * 3 },
    );
    await user.paste(' ');
    await waitFor(
      async () =>
        expect((await listLocalWorkSessions({ limit: 10 })).items[0]!.manual_tac).toBe(
          'METAR TTPP 111800Z= ',
        ),
      { timeout: DRAFT_SAVE_DELAY_MS * 3 },
    );
    expect((await listLocalWorkSessions({ limit: 10 })).items).toHaveLength(1);
  });

  it('keeps the draft in the tab when History cannot save it', async () => {
    installWorkApi();
    const { LocalWorkHistoryDisabledError } =
      await import('@/utils/localWorkSessionStore');
    const backendModule = await import('@/utils/historyBackend');
    const save = vi.fn().mockRejectedValue(new LocalWorkHistoryDisabledError());
    vi.spyOn(backendModule, 'historyBackend').mockReturnValue({
      ...backendModule.historyBackend(undefined),
      save,
    });
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId('tac-editor'));
    await user.paste('METAR');
    await waitFor(() => expect(save).toHaveBeenCalled(), {
      timeout: DRAFT_SAVE_DELAY_MS * 3,
    });
    expect(getWorkState().draftSessionId).toBeNull();
    expect(getWorkState().draft).toBe('METAR');
  });

  it('loads a report handed over from Live map or History', async () => {
    installWorkApi();
    const { onPendingTacConsumed } = renderPage({ pendingTac: 'METAR KJFK 111800Z=' });
    await waitFor(() =>
      expect(screen.getByTestId('tac-editor')).toHaveValue('METAR KJFK 111800Z='),
    );
    expect(onPendingTacConsumed).toHaveBeenCalled();
    expect(sampleSession().id).toBe('s1');
  });
});
