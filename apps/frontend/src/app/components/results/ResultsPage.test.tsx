/**
 * Results page: one report at a time, five steps, notes with Show group,
 * decoded groups with their IWXXM element, and the files; empty, failed,
 * converted, valid and not-valid reports.
 * [Corpus: fr FR-087] [Corpus: ui-style §Results] [Corpus: tests TC-UIR-222]
 */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_CONVERT_OPTIONS, type WorkReport } from '@/models/workReport';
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
  const fields = await convertReport(tac, DEFAULT_CONVERT_OPTIONS, {});
  const report = sampleReport(id, { ...fields, tac, ...extra });
  putReport(report);
  return report;
}

/** Render the page with spies. */
function renderPage() {
  const callbacks = { onEditInConvert: vi.fn(), onOpenRule: vi.fn() };
  render(<ResultsPage {...callbacks} />);
  return callbacks;
}

beforeEach(async () => {
  resetWorkStore();
  resetLocalWorkSessionDbCache();
  await clearLocalWorkSessions();
  HTMLElement.prototype.scrollIntoView = vi.fn();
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
    expect(screen.getByTestId('results-acc-groups')).toHaveTextContent(
      'groups, all decoded.',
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
    await user.click(within(note).getByTestId('results-show-group'));
    expect(screen.getByTestId('results-acc-groups')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    const open = screen
      .getAllByTestId('results-group-row')
      .find((row) => row.getAttribute('aria-expanded') === 'true')!;
    expect(open).toHaveTextContent('NOSIG');
    expect(screen.getByTestId('results-group-detail')).toHaveTextContent(
      'Notes on this group',
    );
    await user.click(
      within(screen.getByTestId('results-group-detail')).getByRole('button', {
        name: 'NOSIG_PRESENT',
      }),
    );
    expect(onOpenRule).toHaveBeenCalledWith('NOSIG_PRESENT');
    expect(HTMLElement.prototype.scrollIntoView).toHaveBeenCalled();

    const wind = screen
      .getAllByTestId('results-group-row')
      .find((row) => row.textContent?.includes('09012KT'))!;
    await user.click(wind);
    expect(screen.getByTestId('results-group-xml')).toHaveTextContent(
      '<iwxxm:surfaceWind>',
    );
    expect(screen.getByTestId('results-group-detail')).toHaveTextContent('None.');
    await user.click(wind);
    expect(screen.queryByTestId('results-group-detail')).not.toBeInTheDocument();
    const terminatorLess = screen
      .getAllByTestId('results-group-row')
      .find((row) => row.textContent?.startsWith('METAR'))!;
    await user.click(terminatorLess);
    expect(screen.getByTestId('results-group-xml')).toHaveTextContent(
      /iwxxm:METAR|not written/,
    );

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
    await user.click(screen.getByTestId('results-acc-groups'));
    expect(screen.getByTestId('results-acc-groups')).toHaveTextContent('not decoded');
    const tagged = screen
      .getAllByTestId('results-group-row')
      .filter((row) => within(row).queryByText(/Error|Warning|Info/));
    expect(tagged.length).toBeGreaterThan(0);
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
        groups: [
          {
            id: 1,
            start: 0,
            end: 5,
            tac: 'METAR',
            words: 'Report type',
            element: null,
            fragment: null,
          },
          {
            id: 2,
            start: 6,
            end: 10,
            tac: 'TTPP',
            words: 'Station',
            element: 'designator',
            fragment: '<d/>',
          },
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
    await user.click(screen.getByTestId('results-acc-groups'));
    const rows = screen.getAllByTestId('results-group-row');
    expect(rows[0]).toHaveTextContent('Warning');
    await user.click(rows[0]!);
    expect(screen.getByTestId('results-group-xml')).toHaveTextContent(
      '(not written to the IWXXM report)',
    );
    await user.selectOptions(screen.getByTestId('results-report-select'), 'nofail');
    expect(screen.getByTestId('results-status')).toHaveTextContent('bad heading');
    await user.selectOptions(screen.getByTestId('results-report-select'), 'nomsg');
    await user.click(screen.getByTestId('results-acc-notes'));
    expect(screen.getByText('No notes.')).toBeInTheDocument();
  });

  it('tags a group with its error note', async () => {
    putReport(
      sampleReport('err', {
        notes: [{ code: 'E', message: 'e', level: 'error', start: 6, end: 10 }],
        groups: [
          {
            id: 1,
            start: 0,
            end: 5,
            tac: 'METAR',
            words: 'Report type',
            element: null,
            fragment: null,
          },
          {
            id: 2,
            start: 6,
            end: 10,
            tac: 'TTPP',
            words: 'Station',
            element: 'designator',
            fragment: '<d/>',
          },
        ],
      }),
    );
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId('results-acc-groups'));
    expect(screen.getAllByTestId('results-group-row')[1]).toHaveTextContent('Error');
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
});
