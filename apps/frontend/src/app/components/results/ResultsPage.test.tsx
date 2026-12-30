/**
 * Results page: one report at a time, five steps, notes with
 * a link to their rule, the Breakdown row, and the files; empty, failed,
 * converted, valid and not-valid reports.
 * [Corpus: fr FR-087 FR-108] [Corpus: ui-style §Results] [Corpus: tests TC-UIR-222 TC-UFB-033]
 */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { WorkReport } from '@/models/workReport';
import { recordedReport } from '@/test/breakdownSamples';
import {
  BAD_METAR,
  BAD_ROUTES,
  GOOD_METAR,
  installWorkApi,
  WORK_FIXTURES,
} from '@/test/workApiFake';
import { sampleReport } from '@/test/workSamples';
import * as api from '@/utils/api';
import { convertReport } from '@/utils/convertFlow';
import {
  clearLocalWorkSessions,
  resetLocalWorkSessionDbCache,
} from '@/utils/localWorkSessionStore';
import { getWorkState, putReport, resetWorkStore } from '@/utils/workStore';
import { ResultsPage } from './ResultsPage';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() },
}));

/** Convert through the fake API and put the report in the store. */
async function storedReport(
  tac: string,
  id: string,
  extra: Partial<WorkReport> = {},
): Promise<WorkReport> {
  const fields = await convertReport({ tac, product: 'METAR', keepRemarks: true }, {});
  const report = sampleReport(id, { ...fields, tac, ...extra });
  putReport(report);
  return report;
}

/** Render the page with spies. */
function renderPage() {
  const callbacks = {
    onEditInConvert: vi.fn(),
    onOpenRule: vi.fn(),
    onNavigate: vi.fn(),
  };
  render(<ResultsPage {...callbacks} />);
  return callbacks;
}

beforeEach(async () => {
  resetWorkStore();
  resetLocalWorkSessionDbCache();
  await clearLocalWorkSessions();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Results page', () => {
  it('asks for a convert when there is no report', async () => {
    const user = userEvent.setup();
    const { onEditInConvert } = renderPage();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Results' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('One report at a time. Open a row to look closer.'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('results-empty')).toHaveTextContent(
      'No report to review yet',
    );
    expect(screen.queryByTestId('results-report-select')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Convert a report' }));
    expect(onEditInConvert).toHaveBeenCalled();
  });

  it('shows a converted report, validates it, and opens each section', async () => {
    installWorkApi({
      validate: {
        body: {
          ...WORK_FIXTURES.validateGood,
          steps: {
            ...WORK_FIXTURES.validateGood.steps,
            xsd: 'skipped',
            schematron: 'skipped',
          },
        },
      },
    });
    await storedReport(GOOD_METAR, 'good');
    const user = userEvent.setup();
    const { onOpenRule } = renderPage();
    const status = screen.getByTestId('results-status');
    expect(within(status).getByRole('status')).toHaveTextContent(
      'Converted. IWXXM is not validated yet',
    );
    expect(status).toHaveTextContent('Next: validate the IWXXM before you send it.');
    expect(screen.getByTestId('results-acc-validation')).toHaveTextContent(
      '3/5Validation3 of 5 steps passed. 2 left.',
    );
    expect(screen.getByTestId('results-acc-notes')).toHaveTextContent(
      'No errors or warnings. 1 info note.',
    );
    expect(screen.getByTestId('results-acc-files')).toHaveTextContent(
      'IWXXM preview (not validated) and the raw TAC.',
    );

    await user.click(screen.getByTestId('results-acc-validation'));
    expect(screen.getByTestId('results-steps')).toHaveTextContent('IWXXM XSD');
    await user.click(
      within(
        screen.getByTestId('results-acc-validation').closest('section')!,
      ).getByRole('button', { name: 'Validate IWXXM' }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('results-status')).toHaveTextContent(
        'Not fully checked — XSD and Schematron did not run',
      ),
    );
    expect(screen.getByTestId('results-status')).toHaveTextContent(
      'Checks passed (2 skipped on this server) · 1 note',
    );
    expect(getWorkState().reports[0]!.validation.state).toBe('passed');

    await user.click(screen.getByTestId('results-acc-notes'));
    expect(screen.getByTestId('results-acc-validation')).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    const note = screen.getByTestId('results-note');
    expect(note).toHaveTextContent('NOSIG_PRESENT');
    await user.click(within(note).getByRole('link', { name: 'NOSIG_PRESENT' }));
    expect(onOpenRule).toHaveBeenCalledWith('NOSIG_PRESENT');

    await user.click(screen.getByTestId('results-acc-files'));
    expect(screen.getByTestId('results-file-xml')).toHaveTextContent('iwxxm:METAR');
    await user.click(screen.getByTestId('results-view-tac'));
    expect(screen.getByTestId('results-view-tac')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByTestId('results-file-tac')).toHaveTextContent(GOOD_METAR);
    await user.click(screen.getByTestId('results-view-xml'));
    expect(screen.getByTestId('results-file-xml')).toBeInTheDocument();
    await user.click(screen.getByTestId('results-acc-files'));
    expect(screen.queryByTestId('results-file-xml')).not.toBeInTheDocument();

    const save = vi.spyOn(api, 'downloadBlob').mockImplementation(() => undefined);
    await user.click(screen.getByTestId('results-download-xml'));
    expect(save).toHaveBeenCalled();
  });

  it('validates from the status strip and picks another report', async () => {
    installWorkApi();
    await storedReport(GOOD_METAR, 'first');
    await storedReport(GOOD_METAR.replace('TTPP', 'TBPB'), 'second');
    const user = userEvent.setup();
    renderPage();
    const select = screen.getByTestId('results-report-select');
    expect(
      within(select)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['METAR TBPB · 18 Dec 12:00', 'METAR TTPP · 18 Dec 12:00']);
    await user.selectOptions(select, 'first');
    expect(getWorkState().activeId).toBe('first');
    expect(screen.getByTestId('results-acc-files')).toBeInTheDocument();
    await user.click(screen.getByTestId('results-validate'));
    await waitFor(() =>
      expect(screen.queryByTestId('results-validate')).not.toBeInTheDocument(),
    );
  });

  it('shows a failed report with Edit in Convert and its error note', async () => {
    installWorkApi(BAD_ROUTES);
    await storedReport(BAD_METAR, 'bad');
    const user = userEvent.setup();
    const { onEditInConvert } = renderPage();
    const status = screen.getByTestId('results-status');
    expect(status).toHaveTextContent('Not converted. Fix the report in Convert');
    expect(status).toHaveTextContent('METAR missing observation time');
    expect(screen.getByTestId('results-acc-validation')).toHaveTextContent(
      '2 of 5 steps passed. 3 left.',
    );
    expect(screen.getByTestId('results-acc-files')).toHaveTextContent(
      'Raw TAC only. No IWXXM was made.',
    );
    await user.click(screen.getByTestId('results-acc-validation'));
    expect(
      within(
        screen.getByTestId('results-acc-validation').closest('section')!,
      ).queryByRole('button', { name: 'Validate IWXXM' }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByTestId('results-acc-notes'));
    const notes = screen.getAllByTestId('results-note');
    expect(notes[0]).toHaveTextContent('Error');
    expect(notes.some((n) => n.textContent?.includes('Warning'))).toBe(true);
    await user.click(screen.getByTestId('results-acc-files'));
    expect(screen.getByTestId('results-view-xml')).toBeDisabled();
    expect(screen.getByTestId('results-file-tac')).toHaveTextContent(BAD_METAR);
    await user.click(within(status).getByRole('button', { name: 'Edit in Convert' }));
    expect(onEditInConvert).toHaveBeenCalled();
  });

  it('shows a failed report without a stop point, and a not-valid report', async () => {
    putReport(
      sampleReport('nofail', { outcome: 'failed', xml: null, failure: 'bad heading' }),
    );
    putReport(sampleReport('nomsg', { outcome: 'failed', xml: null, failure: null }));
    putReport(
      sampleReport('invalid', {
        validation: {
          state: 'failed',
          xsd: 'failed',
          schematron: 'todo',
          messages: ['element not allowed'],
        },
        notes: [
          { code: 'W', message: 'w', level: 'warning', start: 0, end: 5 },
          { code: 'E', message: 'e', level: 'error' },
        ],
      }),
    );
    putReport(
      sampleReport('invalid2', {
        validation: {
          state: 'failed',
          xsd: 'failed',
          schematron: 'todo',
          messages: [],
        },
      }),
    );
    const user = userEvent.setup();
    renderPage();
    expect(screen.getByTestId('results-status')).toHaveTextContent(
      'Not valid. IWXXM failed validation',
    );
    expect(screen.getByTestId('results-status')).toHaveTextContent('Validation failed');
    await user.selectOptions(screen.getByTestId('results-report-select'), 'invalid');
    expect(screen.getByTestId('results-status')).toHaveTextContent(
      'element not allowed',
    );
    await user.click(screen.getByTestId('results-acc-notes'));
    expect(screen.getByTestId('results-acc-notes')).toHaveTextContent(
      '1 error, 1 warning. 0 info notes.',
    );
    await user.selectOptions(screen.getByTestId('results-report-select'), 'nofail');
    expect(screen.getByTestId('results-status')).toHaveTextContent('bad heading');
    await user.selectOptions(screen.getByTestId('results-report-select'), 'nomsg');
    expect(screen.getByText('No notes.')).toBeInTheDocument();
  });

  it('AC28 opens Breakdown from a row with the number of groups, and lists no groups', async () => {
    putReport(recordedReport('sigmet'));
    const user = userEvent.setup();
    const { onNavigate } = renderPage();
    const row = screen.getByTestId('results-breakdown');
    expect(row).toHaveTextContent(
      /^11BreakdownEach TAC group, what it means and its IWXXM\.$/,
    );
    expect(row).toHaveAttribute('href', '/breakdown');
    const order = ['Validation', 'Notes', 'Breakdown', 'Files'];
    expect(
      Array.from(
        document.querySelectorAll('.wp-acc__kicker'),
        (item) => item.textContent,
      ),
    ).toEqual(order);
    expect(screen.queryByText('Decoded groups')).not.toBeInTheDocument();
    await user.click(row);
    expect(onNavigate).toHaveBeenCalledWith('breakdown');
  });

  it('AC28 links each note to its rule and shows the text it is about', async () => {
    const report = recordedReport('metar');
    const start = report.tac.indexOf('9999');
    const code = { code: 'VIS_CODE', message: 'Visibility', level: 'warning' } as const;
    putReport({
      ...report,
      notes: [
        { ...code, start, end: start + 4 },
        { ...code, code: 'WHOLE', start: 0, end: report.tac.length },
        { ...code, code: 'NO_SPAN' },
      ],
    });
    const user = userEvent.setup();
    const { onOpenRule } = renderPage();
    await user.click(screen.getByTestId('results-acc-notes'));
    expect(screen.getAllByTestId('results-note').map((row) => row.textContent)).toEqual(
      [
        'WarningVisibility9999VIS_CODE',
        'WarningVisibilityWHOLE',
        'WarningVisibilityNO_SPAN',
      ],
    );
    const link = screen.getByRole('link', { name: 'VIS_CODE' });
    expect(link).toHaveAttribute('href', '/rule-catalogs');
    await user.click(link);
    expect(onOpenRule).toHaveBeenCalledWith('VIS_CODE');
    expect(
      screen.queryByRole('button', { name: 'Show group' }),
    ).not.toBeInTheDocument();
  });

  it('uses the first report when the active one is gone, and names files from uploads', async () => {
    putReport(sampleReport('upload', { tac: '', source: 'taf.xml', product: 'TAF' }));
    act(() => {
      // An active id that no longer exists.
      void import('@/utils/workStore').then(({ setWorkState }) =>
        setWorkState({ activeId: 'missing' }),
      );
    });
    renderPage();
    await waitFor(() =>
      expect(screen.getByTestId('results-report-select')).toHaveDisplayValue(
        'taf.xml · 18 Dec 12:00',
      ),
    );
  });

  it('UJ-064 an uploaded file shows its values after Validate, without a breakdown', async () => {
    installWorkApi();
    const upload = sampleReport('upload', { tac: '', source: 'metar.xml', groups: [] });
    putReport(upload);
    renderPage();
    const user = userEvent.setup();
    const values = screen.getByTestId('results-acc-values');
    expect(values).toHaveTextContent('Validate the file to read its values');
    expect(screen.queryByTestId('results-breakdown')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('results-validate'));
    await waitFor(() => expect(values).toHaveTextContent('The values in the file'));
    await user.click(values);
    const rows = within(screen.getByTestId('decode-segments'));
    expect(rows.getAllByRole('term').length).toBe(
      getWorkState().reports[0]?.groups.length,
    );
    expect(rows.getAllByRole('term').length).toBeGreaterThan(0);
  });
});
