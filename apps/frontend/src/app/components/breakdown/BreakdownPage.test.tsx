/**
 * Breakdown page: header, group cells, the panel, the parts of the file that
 * are not in the TAC, the table, print, CSV, and the empty page.
 * [Corpus: ui-style §Breakdown] [Corpus: fr FR-108] [Corpus: journeys UJ-103]
 * [Corpus: tests TC-UFB-036]
 */
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { recordedReport, type RecordedName } from '@/test/breakdownSamples';
import * as api from '@/utils/api';
import { BREAKDOWN_COPY_ENTRIES } from '@/utils/breakdownCopy';
import { collectOperatorVisibleCopy } from '@/utils/operatorVisibleCopy';
import {
  getWorkState,
  putReport,
  readStored,
  resetWorkStore,
  setWorkState,
} from '@/utils/workStore';
import { BreakdownPage } from './BreakdownPage';

/** Open the page with recorded reports; the first name is the active one. */
function openPage(...names: RecordedName[]) {
  names.forEach((name) => putReport(recordedReport(name)));
  if (names[0]) {
    setWorkState({ activeId: names[0] });
  }
  const onNavigate = vi.fn();
  render(<BreakdownPage onNavigate={onNavigate} />);
  return onNavigate;
}

/** Cell of a TAC group. */
const cell = (value: string) =>
  screen
    .getAllByTestId('breakdown-cell')
    .find((item) => item.querySelector('.bd-cell__value')?.textContent === value)!;

/** Panel text by part: TAC, meaning, IWXXM. */
const parts = () =>
  screen
    .getAllByTestId('breakdown-part')
    .map((item) => Array.from(item.children, (child) => child.textContent));

beforeEach(() => {
  resetWorkStore();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('AC29 Breakdown page', () => {
  it('has a way back to Results, the report, Edit in Convert and two views', async () => {
    const user = userEvent.setup();
    const onNavigate = openPage('metar', 'taf');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Breakdown' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Results' }));
    expect(onNavigate).toHaveBeenLastCalledWith('results');
    await user.click(screen.getByRole('link', { name: 'Edit in Convert' }));
    expect(onNavigate).toHaveBeenLastCalledWith('converter');
    const views = within(screen.getByRole('group', { name: 'View' }));
    expect(views.getByRole('button', { name: 'Groups' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(views.getByRole('button', { name: 'Table' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByRole('combobox', { name: 'Report' })).toHaveDisplayValue(
      /^METAR TTPP · /,
    );
  });

  it('picks another report, keeps it as the active one, and starts at its first group', async () => {
    const user = userEvent.setup();
    openPage('metar', 'taf');
    await user.click(cell('29/24'));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Report' }), 'taf');
    expect(getWorkState().activeId).toBe('taf');
    expect(readStored().activeId).toBe('taf');
    expect(cell('TAF')).toHaveAttribute('aria-pressed', 'true');
    expect(cell('TEMPO')).toHaveClass('bd-cell--first');
  });

  it('shows the first report when no report is active', () => {
    putReport(recordedReport('metar'));
    act(() => setWorkState({ activeId: null }));
    render(<BreakdownPage onNavigate={vi.fn()} />);
    expect(cell('29/24')).toBeInTheDocument();
  });

  it('sends the user to Convert when there is no report', async () => {
    const user = userEvent.setup();
    const onNavigate = openPage();
    expect(screen.getByTestId('breakdown-empty')).toHaveTextContent('No report');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'View' })).not.toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Convert a report' });
    expect(link).toHaveAttribute('href', '/');
    await user.click(link);
    expect(onNavigate).toHaveBeenCalledWith('converter');
  });
});

describe('AC30 groups view', () => {
  it('shows the parts of the chosen group with their piece of the file', async () => {
    const user = userEvent.setup();
    openPage('metar');
    await user.click(cell('29/24'));
    const panel = screen.getByRole('region', { name: 'Chosen group' });
    expect(panel).toHaveAttribute('aria-live', 'polite');
    expect(
      within(panel).getByRole('heading', {
        level: 2,
        name: 'Air 29 °C, dew point 24 °C',
      }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('breakdown-count')).toHaveTextContent('9 of 12');
    expect(parts()).toEqual([
      [
        '29',
        'Air 29 °C',
        '<iwxxm:airTemperature uom="Cel">29.0</iwxxm:airTemperature>',
      ],
      [
        '24',
        'Dew point 24 °C',
        '<iwxxm:dewpointTemperature uom="Cel">24.0</iwxxm:dewpointTemperature>',
      ],
    ]);
  });

  it('says when a part shares a code or is not written, and repeats the text', async () => {
    const user = userEvent.setup();
    openPage('metar');
    await user.click(cell('-SHRA'));
    expect(parts().map((part) => part[2])).toEqual([
      '<iwxxm:presentWeather xlink:href="http://codes.wmo.int/306/4678/-SHRA"/>',
      'In the same code',
      'In the same code',
    ]);
    await user.click(cell('='));
    expect(parts()).toEqual([
      ['=', 'Marks the end of the report', 'Not written to IWXXM'],
    ]);
    expect(
      screen.getByText('Punctuation. Nothing is written to IWXXM.'),
    ).toBeInTheDocument();
    await user.click(cell('9999'));
    expect(parts().map((part) => part[0])).toEqual(['9999', '9999']);
    expect(
      screen.getAllByText('9999', { selector: '.bd-part__tac--again' }),
    ).toHaveLength(1);
  });

  it('steps through the groups and the parts of the file', async () => {
    const user = userEvent.setup();
    openPage('metar');
    const previous = screen.getByRole('button', { name: 'Previous group' });
    const next = screen.getByRole('button', { name: 'Next group' });
    expect(previous).toBeDisabled();
    await user.click(next);
    expect(cell('TTPP')).toHaveAttribute('aria-pressed', 'true');
    await user.click(previous);
    expect(cell('METAR')).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Grouping tags' }));
    expect(next).toBeDisabled();
    expect(previous).toBeEnabled();
  });

  it('labels advisory lines and draws the widths of each report type', () => {
    openPage('vaa');
    expect(cell('20240923/0130Z')).toHaveTextContent(/^DTG20240923\/0130Z/);
    expect(screen.getByTestId('breakdown-groups')).toHaveClass('bd-cells--lines');
  });

  it('gives the area of a SIGMET two columns', () => {
    openPage('sigmet');
    expect(screen.getByTestId('breakdown-groups')).toHaveClass('bd-cells--wide-cells');
    const wide = screen
      .getAllByTestId('breakdown-cell')
      .filter((item) => item.classList.contains('bd-cell--wide'));
    expect(wide).toHaveLength(1);
    expect(wide[0]).toHaveTextContent('Inside a four-sided area');
  });

  it.each([
    ['metar', 'METAR', 'bd-part--large'],
    ['metar', '10012KT', 'bd-part--large'],
    ['vaa', 'KARYMSKY 1000-13', 'bd-part--small'],
    ['vaa', 'TOKYO', 'bd-part--large'],
    ['taf', '2412/2512', 'bd-part--large'],
  ] as const)('%s %s has %s text', async (name, value, className) => {
    const user = userEvent.setup();
    openPage(name);
    await user.click(cell(value));
    expect(screen.getAllByTestId('breakdown-part')[0]!.parentElement).toHaveClass(
      className,
    );
  });

  it('uses the middle size for a date', async () => {
    const user = userEvent.setup();
    openPage('vaa');
    await user.click(cell('20240923/0130Z'));
    expect(screen.getAllByTestId('breakdown-part')[0]!.parentElement).toHaveClass(
      'bd-part--medium',
    );
  });

  it('shows the groups of a report that did not convert', () => {
    putReport(recordedReport('metar', { xml: null, outcome: 'failed' }));
    render(<BreakdownPage onNavigate={vi.fn()} />);
    expect(screen.queryByText('Not in the TAC:')).not.toBeInTheDocument();
    expect(parts()[0]![2]).toBe('Not written to IWXXM');
  });

  it('has no panel for a report without text', () => {
    putReport(recordedReport('metar', { xml: null, tac: '', groups: [] }));
    render(<BreakdownPage onNavigate={vi.fn()} />);
    expect(screen.queryByTestId('breakdown-panel')).not.toBeInTheDocument();
  });
});

describe('AC31 parts that are not in the TAC', () => {
  it('opens the file header, the report status and the grouping tags', async () => {
    const user = userEvent.setup();
    openPage('metar');
    const group = screen.getByRole('group', {
      name: 'Parts of the file that are not in the TAC',
    });
    expect(group).toHaveTextContent('Not in the TAC:');
    const chips = within(group).getAllByRole('button');
    expect(chips.map((chip) => chip.textContent)).toEqual([
      'File header',
      'Report status',
      'Grouping tags',
    ]);
    await user.click(chips[1]!);
    expect(chips[1]).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('breakdown-count')).toBeEmptyDOMElement();
    expect(parts()[0]).toEqual([
      'reportStatus',
      'Not a correction or amendment',
      'reportStatus="NORMAL"',
    ]);
    expect(screen.getAllByTestId('breakdown-part')[0]!.parentElement).toHaveClass(
      'bd-parts--extra',
      'bd-part--small',
    );
  });
});

describe('AC32 table view', () => {
  it('lists every group, prints, and downloads a CSV', async () => {
    const user = userEvent.setup();
    openPage('taf');
    await user.click(screen.getByRole('button', { name: 'Table' }));
    const table = screen.getByRole('table', { name: 'Breakdown' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((item) => item.textContent),
    ).toEqual(['TAC', 'Decoded', 'IWXXM']);
    const rows = within(table).getAllByTestId('breakdown-row');
    const end = rows.find((row) => row.textContent?.startsWith('='))!;
    expect(end).toHaveTextContent('Not written to IWXXM');
    expect(table.querySelectorAll('.bd-row__tac--inner').length).toBeGreaterThan(1);
    expect(rows.slice(-3).map((row) => row.children[0]!.textContent)).toEqual([
      'File header',
      'Report status',
      'Grouping tags',
    ]);

    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    await user.click(screen.getByRole('button', { name: 'Print' }));
    expect(print).toHaveBeenCalledOnce();

    const save = vi.spyOn(api, 'downloadBlob').mockImplementation(() => undefined);
    await user.click(screen.getByRole('button', { name: 'Download CSV' }));
    const [blob, name] = save.mock.calls[0]!;
    expect(name).toMatch(/-breakdown\.csv$/);
    expect(blob.type).toBe('text/csv;charset=utf-8');
  });
});

describe('Breakdown words', () => {
  it('are in the copy catalog', () => {
    const ids = new Set(collectOperatorVisibleCopy().map((entry) => entry.id));
    expect(BREAKDOWN_COPY_ENTRIES.every((entry) => ids.has(entry.id))).toBe(true);
  });
});
