/**
 * Convert page from paste to send: draft, working (cancel), failed (where it
 * stopped), converted, validated, offline, input checks, terms, files.
 * [Corpus: fr FR-085 FR-086] [Corpus: ui-style §Convert] [Corpus: tests TC-UIR-220]
 */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  BAD_METAR,
  BAD_ROUTES,
  GOOD_METAR,
  installWorkApi,
  jsonResponse,
} from '@/test/workApiFake';
import * as api from '@/utils/api';
import {
  clearLocalWorkSessions,
  resetLocalWorkSessionDbCache,
} from '@/utils/localWorkSessionStore';
import {
  acknowledgeSiteTerms,
  clearPrivacyPreferences,
  savePrivacyPreferences,
} from '@/utils/privacyPreferences';
import { getWorkState, resetWorkStore } from '@/utils/workStore';
import { withSiteTermsGateStorage } from '@/test/setup';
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

/** Type a report and press Convert. */
async function convertText(user: ReturnType<typeof userEvent.setup>, text: string) {
  const editor = screen.getByTestId('tac-editor');
  await user.clear(editor);
  await user.click(editor);
  await user.paste(text);
  await user.click(screen.getByTestId('convert-button'));
}

beforeEach(async () => {
  resetWorkStore();
  resetLocalWorkSessionDbCache();
  await clearLocalWorkSessions();
  clearPrivacyPreferences();
  acknowledgeSiteTerms();
});

afterEach(() => {
  vi.unstubAllGlobals();
  toasts.success.mockClear();
  toasts.error.mockClear();
  toasts.message.mockClear();
});

describe('Convert page', () => {
  it('shows the draft state with the design heading and controls', () => {
    installWorkApi();
    renderPage();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Convert' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('convert-result-empty')).toHaveTextContent(
      'The result appears here after you convert.',
    );
    expect(screen.getByTestId('convert-open-recent')).toHaveTextContent('Recent (0)');
    expect(screen.getByTestId('convert-download-latest')).toBeDisabled();
    // No report text yet, so no detected type (design-fidelity finding 5).
    expect(screen.queryByTestId('convert-detected-type')).not.toBeInTheDocument();
  });

  it('refuses an empty report and one that is too long', async () => {
    installWorkApi();
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId('convert-button'));
    expect(screen.getByTestId('convert-input-error')).toHaveTextContent(
      'Paste or type a report first.',
    );
    expect(screen.getByTestId('tac-editor')).toHaveAttribute('aria-invalid', 'true');
    await user.click(screen.getByTestId('tac-editor'));
    await user.paste('M');
    expect(screen.queryByTestId('convert-input-error')).not.toBeInTheDocument();
    act(() => {
      // A paste far over the limit.
      const editor = screen.getByTestId('tac-editor');
      Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        'value',
      )!.set!.call(editor, 'x'.repeat(100_001));
      editor.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await user.click(screen.getByTestId('convert-button'));
    expect(screen.getByTestId('convert-input-error')).toHaveTextContent(
      'longer than 100,000',
    );
    await user.click(screen.getByTestId('convert-new-tac'));
    expect(screen.getByTestId('tac-editor')).toHaveValue('');
    expect(screen.queryByTestId('convert-input-error')).not.toBeInTheDocument();
  });

  it('converts an example, opens each section, validates, downloads and sends', async () => {
    const fetchMock = installWorkApi();
    const save = vi.spyOn(api, 'downloadBlob').mockImplementation(() => undefined);
    const user = userEvent.setup();
    const { onNavigate, onOpenRule } = renderPage();
    await user.selectOptions(screen.getByTestId('convert-examples'), 'metar');
    expect(screen.getByTestId('tac-editor')).toHaveValue(GOOD_METAR);
    await user.click(screen.getByTestId('convert-button'));

    const result = await screen.findByTestId('convert-result');
    expect(result).toHaveAttribute('data-stage', 'converted');
    expect(
      screen.getByRole('heading', { name: 'Converted. IWXXM is not validated yet' }),
    ).toBeInTheDocument();
    expect(result).toHaveTextContent('0 errors · 1 note · validation 3 of 5');
    expect(fetchMock).toHaveBeenCalledTimes(3);
    // Validation is open first, with three steps done.
    const steps = screen.getByTestId('convert-validation-steps');
    expect(
      within(steps)
        .getAllByRole('listitem')
        .map((li) => li.getAttribute('data-state')),
    ).toEqual(['done', 'passed', 'passed', 'todo', 'todo']);

    await user.click(screen.getByTestId('convert-acc-validation'));
    expect(screen.getByTestId('convert-acc-validation')).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await user.click(screen.getByTestId('convert-acc-notes'));
    expect(screen.getByTestId('convert-acc-notes')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByTestId('convert-acc-validation')).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await user.click(screen.getByRole('button', { name: 'NOSIG_PRESENT' }));
    expect(onOpenRule).toHaveBeenCalledWith('NOSIG_PRESENT');
    await user.click(screen.getByTestId('convert-acc-decoded'));
    expect(screen.getByTestId('decode-segments')).toHaveTextContent(
      'Surface wind from 90° at 12 kt',
    );
    expect(screen.getByTestId('decode-segments').parentElement).toHaveTextContent(
      'Profile: ICAO / WMO Annex 3 (ICAO Annex 3 sets the international rules for aviation weather reports. The profile is the edition used to decode this report.) (2025)',
    );
    await user.click(screen.getByTestId('convert-acc-xml'));
    expect(screen.getByTestId('iwxxm-preview-xml')).toHaveTextContent('iwxxm:METAR');
    await user.click(screen.getByTestId('convert-acc-xml'));
    expect(screen.queryByTestId('iwxxm-preview-xml')).not.toBeInTheDocument();

    await user.click(screen.getByTestId('convert-download-latest'));
    expect(save).toHaveBeenLastCalledWith(expect.any(Blob), 'METARTTP.xml');

    await user.click(screen.getByTestId('validate-iwxxm-report'));
    await waitFor(() =>
      expect(screen.getByTestId('convert-result')).toHaveAttribute(
        'data-stage',
        'valid',
      ),
    );
    expect(
      screen.getByRole('heading', {
        name: 'Not fully checked — XSD and Schematron did not run',
      }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('convert-status-strip')).toHaveTextContent(
      'Checks passed (2 skipped on this server) · 1 note',
    );
    await user.click(screen.getByTestId('convert-download-xml'));
    expect(save).toHaveBeenCalledTimes(2);
    await user.click(screen.getByTestId('convert-send'));
    expect(onNavigate).toHaveBeenCalledWith('dissemination');
    await user.click(screen.getByTestId('convert-review-results'));
    expect(onNavigate).toHaveBeenCalledWith('results');
    await waitFor(() =>
      expect(screen.getByTestId('convert-open-recent')).toHaveTextContent('Recent (1)'),
    );
  });

  it('copies the IWXXM text and says when it could not', async () => {
    installWorkApi();
    const user = userEvent.setup();
    const writeText = vi
      .spyOn(navigator.clipboard, 'writeText')
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('denied'));
    renderPage();
    await convertText(user, GOOD_METAR);
    await user.click(await screen.findByTestId('convert-copy-xml'));
    await waitFor(() => expect(toasts.success).toHaveBeenCalledWith('IWXXM copied'));
    await user.click(screen.getByTestId('convert-copy-xml'));
    await waitFor(() =>
      expect(toasts.error).toHaveBeenCalledWith(
        expect.stringMatching(/Could not copy/),
      ),
    );
    expect(writeText).toHaveBeenCalledTimes(2);
  });

  it('shows where a failed report stopped, the rule, and how to fix it', async () => {
    installWorkApi(BAD_ROUTES);
    const user = userEvent.setup();
    const { onOpenRule } = renderPage();
    await convertText(user, BAD_METAR);
    const failed = await screen.findByTestId('convert-failed');
    expect(within(failed).getByRole('alert')).toHaveTextContent(
      'Not converted. 1 error to fix',
    );
    expect(screen.getByTestId('convert-stop-position')).toHaveTextContent(
      'Group 3 of 8 · observation time',
    );
    expect(
      within(screen.getByTestId('convert-stopped-text')).getByText('1118Z').tagName,
    ).toBe('MARK');
    expect(screen.getByTestId('convert-fix-hint')).toHaveTextContent(
      'To fix: Write the day and time as six digits and Z',
    );
    expect(failed).toHaveTextContent('The 5 groups after it were not checked.');
    expect(screen.getByTestId('tac-editor').style.border).toContain('2px');
    await user.click(screen.getByTestId('convert-stop-rule'));
    expect(onOpenRule).toHaveBeenCalledWith('MISSING_OBS_TIME');
    await user.click(screen.getByTestId('convert-edit-report'));
    expect(screen.getByTestId('tac-editor')).toHaveFocus();
    expect(screen.getByTestId('convert-download-latest')).toBeDisabled();
  });

  it('shows a failed report without a stop point', async () => {
    installWorkApi({
      convert: {
        status: 400,
        body: {
          detail: {
            message: 'All conversions failed',
            errors: ['bad heading'],
            issues: [],
            total_errors: 1,
          },
        },
      },
    });
    const user = userEvent.setup();
    renderPage();
    await convertText(user, GOOD_METAR);
    const failed = await screen.findByTestId('convert-failed');
    expect(failed).toHaveTextContent('bad heading');
    expect(screen.queryByTestId('convert-stop-position')).not.toBeInTheDocument();
  });

  it('shows the step while converting and cancels on request', async () => {
    let release: (value: Response) => void = () => undefined;
    installWorkApi({
      convert: () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    });
    const user = userEvent.setup();
    renderPage();
    await convertText(user, GOOD_METAR);
    const working = await screen.findByTestId('convert-working');
    await waitFor(() => expect(working).toHaveTextContent('Step 3 of 3'));
    expect(screen.getByTestId('convert-button')).toHaveTextContent('Converting…');
    // Busy, not disabled, so focus stays on it (ADV-FE-08); New TAC and the text wait (ADV-FE-04).
    expect(screen.getByTestId('convert-button')).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByTestId('convert-button')).toHaveFocus();
    await user.click(screen.getByTestId('convert-button'));
    expect(screen.getByTestId('convert-new-tac')).toBeDisabled();
    expect(screen.getByTestId('convert-examples')).toBeDisabled();
    expect(screen.getByTestId('tac-editor')).toHaveAttribute('readonly');
    expect(
      within(screen.getByTestId('convert-working-steps'))
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['✓ Decode · done', '✓ TAC syntax · passed', '◐ Convert · working']);
    await user.click(screen.getByTestId('convert-cancel'));
    // The fake answers once cancelled: the page ignores it.
    release(new Response('{}'));
    await waitFor(() =>
      expect(toasts.message).toHaveBeenCalledWith(
        'Conversion cancelled. Your report is unchanged.',
      ),
    );
    expect(screen.getByTestId('convert-result-empty')).toBeInTheDocument();
  });

  it('keeps the report and says what still works when the service is unreachable', async () => {
    const fetchMock = installWorkApi({ decode: new TypeError('Failed to fetch') });
    const user = userEvent.setup();
    renderPage();
    await convertText(user, GOOD_METAR);
    const offline = await screen.findByTestId('convert-offline');
    expect(within(offline).getByRole('alert')).toHaveTextContent(
      "Can't reach the conversion service",
    );
    expect(offline).toHaveTextContent(
      'Your report is saved on this device. Nothing was lost.',
    );
    expect(offline).toHaveTextContent('Editing this report');
    expect(screen.getByTestId('convert-offline-facts')).toHaveTextContent(
      /Last tried \d\d:\d\d UTC · NETWORK_ERROR/,
    );
    expect(screen.getByTestId('convert-service-status')).toHaveAttribute(
      'href',
      expect.stringContaining('/health'),
    );
    expect(screen.getByTestId('tac-editor')).toHaveValue(GOOD_METAR);
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      const { WORK_FIXTURES } = await import('@/test/workApiFake');
      if (url.endsWith('/decode-tac')) return jsonResponse(WORK_FIXTURES.decodeGood);
      if (url.endsWith('/lint-tac')) return jsonResponse(WORK_FIXTURES.lintGood);
      return jsonResponse(WORK_FIXTURES.convertGood);
    });
    await user.click(screen.getByTestId('convert-try-again'));
    expect(await screen.findByTestId('convert-result')).toBeInTheDocument();
  });

  it('shows the offline panel for a validate that cannot reach the service', async () => {
    installWorkApi({ validate: { status: 503, body: { detail: 'down' } } });
    const user = userEvent.setup();
    renderPage();
    await convertText(user, GOOD_METAR);
    await user.click(await screen.findByTestId('validate-iwxxm-report'));
    expect(await screen.findByTestId('convert-offline')).toHaveTextContent('HTTP 503');
  });

  it('says when the service refuses a request', async () => {
    installWorkApi({ lint: { status: 422, body: { detail: 'product is required' } } });
    const user = userEvent.setup();
    renderPage();
    await convertText(user, GOOD_METAR);
    await waitFor(() =>
      expect(toasts.error).toHaveBeenCalledWith('product is required'),
    );
    expect(screen.getByTestId('convert-result-empty')).toBeInTheDocument();
  });

  it('shows the not-valid strip when validation fails', async () => {
    installWorkApi({
      validate: {
        body: {
          is_valid: false,
          layers_failed: ['XML_SCHEMA'],
          issues: [{ message: 'bad element', severity: 'error' }],
        },
      },
    });
    const user = userEvent.setup();
    renderPage();
    await convertText(user, GOOD_METAR);
    await user.click(await screen.findByTestId('validate-iwxxm-report'));
    await waitFor(() =>
      expect(screen.getByTestId('convert-result')).toHaveAttribute(
        'data-stage',
        'invalid',
      ),
    );
    expect(screen.getByTestId('convert-status-strip')).toHaveTextContent(
      'Not valid. IWXXM failed validation',
    );
    expect(screen.getByTestId('convert-validation-messages')).toHaveTextContent(
      'bad element',
    );
    await user.click(screen.getByTestId('convert-acc-xml'));
    expect(screen.getByTestId('convert-acc-xml')).toHaveTextContent(
      'Validation failed',
    );
  });

  it('asks for the terms once before the first convert', async () => {
    installWorkApi();
    withSiteTermsGateStorage(() => localStorage.clear());
    const user = userEvent.setup();
    renderPage();
    await convertText(user, GOOD_METAR);
    expect(await screen.findByTestId('site-terms-gate')).toBeInTheDocument();
    await user.click(screen.getByTestId('site-terms-ack'));
    await user.click(screen.getByTestId('site-terms-continue'));
    expect(await screen.findByTestId('convert-result')).toBeInTheDocument();
  });

  it('lists, downloads, removes and zips the files of the session', async () => {
    installWorkApi();
    const save = vi.spyOn(api, 'downloadBlob').mockImplementation(() => undefined);
    const user = userEvent.setup();
    renderPage();
    await convertText(user, GOOD_METAR);
    await screen.findByTestId('convert-result');
    await convertText(user, GOOD_METAR.replace('TTPP', 'TBPB'));
    await waitFor(() => expect(getWorkState().reports).toHaveLength(2));
    await user.click(screen.getByTestId('convert-acc-files'));
    const rows = screen.getAllByTestId('convert-file-row');
    expect(rows[0]).toHaveTextContent('METAR TBPB 111800Z → METARTBP.xml');
    await user.click(
      within(rows[0]!).getByRole('button', { name: 'Download METARTBP.xml' }),
    );
    expect(save).toHaveBeenLastCalledWith(expect.any(Blob), 'METARTBP.xml');
    await user.click(screen.getByTestId('download-zip-button'));
    await waitFor(() =>
      expect(save).toHaveBeenLastCalledWith(
        expect.any(Blob),
        expect.stringMatching(/\.zip$/),
      ),
    );
    await user.click(
      within(rows[1]!).getByRole('button', { name: 'Remove METAR TTPP 111800Z' }),
    );
    expect(screen.getAllByTestId('convert-file-row')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Remove METAR TBPB 111800Z' }));
    expect(screen.getByTestId('convert-result-empty')).toBeInTheDocument();
  });

  it('keeps converting when History is off on this device', async () => {
    installWorkApi();
    savePrivacyPreferences({ workHistoryLocal: false });
    const user = userEvent.setup();
    renderPage();
    await convertText(user, GOOD_METAR);
    expect(await screen.findByTestId('convert-result')).toBeInTheDocument();
    expect(getWorkState().reports[0]!.sessionId).toBeNull();
  });
});
