/**
 * Convert page from paste to download with one report: draft, working (Stop),
 * failed, converted, validated, offline, input checks, terms.
 * [Corpus: fr FR-085 FR-086] [Corpus: ui-style §Convert] [Corpus: tests TC-UIR-220]
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  BAD_METAR,
  BAD_ROUTES,
  GOOD_METAR,
  WORK_FIXTURES,
  installWorkApi,
  jsonResponse,
} from '@/test/workApiFake';
import * as api from '@/utils/api';
import { CONVERT_EXAMPLES } from '@/utils/convertExamples';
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
    fireEvent.change(screen.getByTestId('tac-editor'), {
      target: { value: 'x'.repeat(100_001) },
    });
    await user.click(screen.getByTestId('convert-button'));
    expect(screen.getByTestId('convert-input-error')).toHaveTextContent(
      'longer than 100,000',
    );
    await user.click(screen.getByTestId('convert-new-tac'));
    expect(screen.getByTestId('tac-editor')).toHaveValue('');
    expect(screen.queryByTestId('convert-input-error')).not.toBeInTheDocument();
  });

  it('converts an example, validates and downloads', async () => {
    const fetchMock = installWorkApi();
    const save = vi.spyOn(api, 'downloadBlob').mockImplementation(() => undefined);
    const user = userEvent.setup();
    const { onNavigate } = renderPage();
    await user.selectOptions(screen.getByTestId('convert-examples'), 'METAR');
    expect(screen.getByTestId('tac-editor')).toHaveValue(CONVERT_EXAMPLES.METAR);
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
    expect(screen.queryByTestId('convert-validation-steps')).not.toBeInTheDocument();
    // The design has one section only: Results shows the notes, the values and the XML.
    expect(within(result).getAllByRole('heading', { level: 3 })).toHaveLength(1);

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
      screen.getByRole('heading', { name: 'Passed — IWXXM ready to send' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('convert-status-strip')).toHaveTextContent(
      'XSD and Schematron passed · 1 note',
    );
    await user.click(screen.getByTestId('convert-download-xml'));
    expect(save).toHaveBeenCalledTimes(2);
    await user.click(screen.getByTestId('convert-review-results'));
    expect(onNavigate).toHaveBeenCalledWith('results');
    await waitFor(() =>
      expect(screen.getByTestId('convert-open-recent')).toHaveTextContent('Recent (1)'),
    );
  });

  it('says what is wrong with a failed report and how to fix it', async () => {
    installWorkApi(BAD_ROUTES);
    const user = userEvent.setup();
    renderPage();
    await convertText(user, BAD_METAR);
    const result = await screen.findByTestId('convert-result');
    expect(result).toHaveAttribute('data-stage', 'failed');
    expect(screen.getByTestId('convert-status-strip')).toHaveTextContent(
      'Not convertedNo IWXXM was made. Fix the report and convert again.',
    );
    expect(screen.getByTestId('convert-row')).toHaveTextContent(
      'Write the day and time as six digits and Z',
    );
    expect(screen.getByTestId('convert-download-latest')).toBeDisabled();
    expect(screen.queryByTestId('convert-acc-validation')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Fix TTPP' }));
    expect(screen.getByTestId('report-form')).toBeInTheDocument();
  });

  it('shows a failed report without a stop point', async () => {
    installWorkApi({
      convert: {
        body: {
          ok: false,
          reports: [
            {
              ...WORK_FIXTURES.convertBad.reports[0]!,
              iwxxm: null,
              stopped_at: null,
              issues: [
                {
                  ...WORK_FIXTURES.convertBad.reports[0]!.issues[0]!,
                  message: 'bad heading',
                },
              ],
            },
          ],
        },
      },
    });
    const user = userEvent.setup();
    renderPage();
    await convertText(user, GOOD_METAR);
    expect(await screen.findByTestId('convert-row')).toHaveTextContent('bad heading');
  });

  it('stops on request, and ignores the answer that comes after', async () => {
    let release: (value: Response) => void = () => undefined;
    const fetchMock = installWorkApi({
      convert: () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    });
    const user = userEvent.setup();
    renderPage();
    await convertText(user, GOOD_METAR);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(screen.getByTestId('convert-result')).toHaveAttribute(
      'data-stage',
      'working',
    );
    expect(screen.getByTestId('convert-button')).toHaveTextContent('Converting');
    // Busy, not disabled, so focus stays on it (ADV-FE-08).
    expect(screen.getByTestId('convert-button')).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByTestId('convert-button')).toHaveFocus();
    await user.click(screen.getByTestId('convert-button'));
    expect(fetchMock).toHaveBeenCalledTimes(3);
    await user.click(screen.getByTestId('convert-stop'));
    release(jsonResponse(WORK_FIXTURES.convertGood));
    await waitFor(() =>
      expect(toasts.message).toHaveBeenCalledWith(
        'Stopped. Finished reports are kept.',
      ),
    );
    expect(screen.getByTestId('convert-result-empty')).toBeInTheDocument();
    expect(screen.getByTestId('tac-editor')).toHaveValue(GOOD_METAR);
  });

  it('New TAC during a run ends it and clears the page', async () => {
    let release: (value: Response) => void = () => undefined;
    installWorkApi({
      decode: () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    });
    const user = userEvent.setup();
    renderPage();
    await convertText(user, GOOD_METAR);
    await user.click(screen.getByTestId('convert-new-tac'));
    release(jsonResponse(WORK_FIXTURES.decodeGood));
    await waitFor(() =>
      expect(screen.getByTestId('convert-result-empty')).toBeInTheDocument(),
    );
    expect(screen.getByTestId('tac-editor')).toHaveValue('');
    expect(getWorkState().reports).toHaveLength(0);
  });

  it('does not convert again when nothing has changed', async () => {
    const fetchMock = installWorkApi();
    const user = userEvent.setup();
    renderPage();
    await convertText(user, GOOD_METAR);
    await screen.findByTestId('convert-acc-validation');
    expect(screen.getByTestId('convert-button')).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.click(screen.getByTestId('convert-button'));
    expect(fetchMock).toHaveBeenCalledTimes(3);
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
      'Your reports are kept. Try again continues with the ones left.',
    );
    expect(offline).toHaveTextContent('Editing this report');
    expect(screen.getByTestId('convert-offline-facts')).toHaveTextContent(
      /Last tried \d\d:\d\d UTC · NETWORK_ERROR/,
    );
    expect(screen.getByTestId('tac-editor')).toHaveValue(GOOD_METAR);
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/decode-tac')) return jsonResponse(WORK_FIXTURES.decodeGood);
      if (url.endsWith('/lint-tac')) return jsonResponse(WORK_FIXTURES.lintGood);
      return jsonResponse(WORK_FIXTURES.convertGood);
    });
    await user.click(screen.getByTestId('convert-try-again'));
    expect(await screen.findByTestId('convert-result')).toBeInTheDocument();
  });

  it('shows the offline panel for a validate that cannot reach the service', async () => {
    installWorkApi({ validate: { status: 503, body: { message: 'down' } } });
    const user = userEvent.setup();
    renderPage();
    await convertText(user, GOOD_METAR);
    await user.click(await screen.findByTestId('validate-iwxxm-report'));
    expect(await screen.findByTestId('convert-offline')).toHaveTextContent('HTTP 503');
  });

  it('says when the service refuses a request', async () => {
    installWorkApi({ lint: { status: 401, body: { message: 'Sign in again' } } });
    const user = userEvent.setup();
    renderPage();
    await convertText(user, GOOD_METAR);
    await waitFor(() => expect(toasts.error).toHaveBeenCalledWith('Sign in again'));
    expect(screen.getByTestId('convert-result-empty')).toBeInTheDocument();
  });

  it('shows the not-valid strip when validation fails', async () => {
    installWorkApi({
      validate: {
        body: {
          ...WORK_FIXTURES.validateBad,
          issues: [{ ...WORK_FIXTURES.validateBad.issues[0]!, message: 'bad element' }],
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
    expect(screen.getByTestId('convert-acc-validation')).toHaveTextContent(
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

  it('names each download by its station, and zips several files', async () => {
    installWorkApi();
    const save = vi.spyOn(api, 'downloadBlob').mockImplementation(() => undefined);
    const user = userEvent.setup();
    renderPage();
    await convertText(user, GOOD_METAR.replace('TTPP', 'TBPB'));
    await screen.findByTestId('convert-acc-validation');
    await user.click(screen.getByTestId('convert-download-latest'));
    expect(save).toHaveBeenLastCalledWith(expect.any(Blob), 'METARTBP.xml');
    await user.click(screen.getByTestId('convert-new-tac'));
    await convertText(user, `${GOOD_METAR}\n${GOOD_METAR.replace('TTPP', 'TBPB')}`);
    await user.click(await screen.findByRole('button', { name: 'Validate 2' }));
    await user.click(await screen.findByTestId('download-zip-button'));
    await waitFor(() =>
      expect(save).toHaveBeenLastCalledWith(
        expect.any(Blob),
        expect.stringMatching(/\.zip$/),
      ),
    );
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
