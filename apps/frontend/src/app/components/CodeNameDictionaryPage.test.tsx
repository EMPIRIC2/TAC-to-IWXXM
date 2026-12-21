/**
 * Code names page: groups, product chips, search, status, failures.
 * [Corpus: fr FR-044 FR-084] [Corpus: tests TC-UIR3-CODES]
 */
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as api from '@/utils/api';
import * as analytics from '@/utils/usageAnalytics';
import { CodeNameDictionaryPage } from './CodeNameDictionaryPage';

const ITEMS = [
  {
    id: 'CB',
    code: 'CB',
    meaning: 'cumulonimbus',
    products: ['METAR', 'SIGMET'],
    countries: ['INTL'],
    wmo_amendment: 'WMO No. 306',
  },
  {
    id: 'AUTO',
    code: 'AUTO',
    meaning: 'automated observation',
    products: [],
    countries: [],
    wmo_amendment: null,
  },
  {
    id: 'TS',
    code: 'TS',
    meaning: 'thunderstorm',
    products: ['METAR'],
    countries: ['INTL'],
    wmo_amendment: 'Amd 77',
  },
];

const onNavigate = vi.fn();
const head = (id: string) =>
  within(screen.getByTestId(`codes-group-${id}`)).getAllByRole('button')[0]!;

describe('CodeNameDictionaryPage', () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    onNavigate.mockClear();
    fetchSpy = vi
      .spyOn(api, 'fetchCodeNameDictionary')
      .mockResolvedValue({ items: ITEMS, facets: {} } as never);
  });
  afterEach(() => vi.restoreAllMocks());

  it('shows the count, WMO tooltip, Glossary link, chips and four closed groups', async () => {
    const user = userEvent.setup();
    render(<CodeNameDictionaryPage onNavigate={onNavigate} />);
    expect(screen.getByTestId('code-name-dictionary-count')).toHaveTextContent(
      'Loading code names…',
    );
    expect(await screen.findByText('3 code names')).toBeInTheDocument();
    expect(screen.getByText(/3 abbreviations from/)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /WMO No\. 306.*Manual on Codes/ }),
    ).toBeInTheDocument();
    await user.click(screen.getByTestId('codes-glossary-link'));
    expect(onNavigate).toHaveBeenCalledWith('glossary');
    const chips = within(screen.getByRole('group', { name: 'Product' })).getAllByRole(
      'button',
    );
    expect(chips.map((chip) => chip.textContent)).toEqual([
      'All',
      'METAR',
      'SPECI',
      'TAF',
      'SIGMET',
      'AIRMET',
      'VAA',
      'TCA',
      'SWXA',
    ]);
    expect(chips[0]).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('2 codes.')).toBeInTheDocument();
    expect(screen.getByText('1 code.')).toBeInTheDocument();
    expect(head('af')).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens a group as a table with used-in pills and defined-in', async () => {
    const user = userEvent.setup();
    render(<CodeNameDictionaryPage onNavigate={onNavigate} />);
    await screen.findByText('3 code names');
    await user.click(head('af'));
    expect(screen.getByTestId('code-name-dictionary-count')).toHaveTextContent(
      '3 code names · showing A to F',
    );
    const table = screen.getByTestId('code-name-dictionary-table');
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((th) => th.textContent),
    ).toEqual(['Code', 'Meaning', 'Used in', 'Defined in']);
    const cb = screen.getByTestId('code-name-row-CB');
    expect(within(cb).getByRole('rowheader')).toHaveTextContent('CB');
    expect(cb).toHaveTextContent('METARSIGMET');
    expect(cb).toHaveTextContent('WMO No. 306');
    await user.click(head('gm'));
    expect(
      within(screen.getByTestId('codes-group-gm')).getByText('No codes in this range.'),
    ).toBeInTheDocument();
    expect(head('af')).toHaveAttribute('aria-expanded', 'false');
  });

  it('filters by product chip and search', async () => {
    const user = userEvent.setup();
    const track = vi.spyOn(analytics, 'trackUsage').mockReturnValue(true);
    render(<CodeNameDictionaryPage onNavigate={onNavigate} />);
    await screen.findByText('3 code names');
    await user.click(screen.getByRole('button', { name: 'SIGMET' }));
    expect(screen.getByRole('button', { name: 'SIGMET' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByTestId('code-name-dictionary-count')).toHaveTextContent(
      '1 code used in SIGMET',
    );
    expect(
      within(screen.getByTestId('codes-group-af')).getByText('1 code used in SIGMET.'),
    ).toBeInTheDocument();
    await user.click(head('tz'));
    expect(
      screen.getByText('No codes in this range are used in SIGMET.'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'All' }));
    await user.type(screen.getByTestId('code-name-dictionary-search'), 'thunder');
    expect(screen.getByTestId('code-name-dictionary-count')).toHaveTextContent(
      '1 of 3 code names · showing T to Z',
    );
    expect(track).toHaveBeenCalledTimes(1);
    await user.click(head('af'));
    expect(
      screen.getByText('No codes in this range match your search.'),
    ).toBeInTheDocument();
  });

  it('says when the list cannot be loaded and retries', async () => {
    const user = userEvent.setup();
    fetchSpy.mockRejectedValueOnce(new Error('down'));
    render(<CodeNameDictionaryPage onNavigate={onNavigate} />);
    expect(await screen.findByTestId('code-name-dictionary-error')).toHaveTextContent(
      'could not be loaded',
    );
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('3 code names')).toBeInTheDocument();
  });

  it('copes with a reply without items and with answers after closing', async () => {
    fetchSpy.mockResolvedValueOnce({} as never);
    render(<CodeNameDictionaryPage onNavigate={onNavigate} />);
    expect(await screen.findByText('0 code names')).toBeInTheDocument();
    let resolve: (value: unknown) => void = () => undefined;
    fetchSpy.mockReturnValueOnce(new Promise((r) => (resolve = r)) as never);
    const second = render(<CodeNameDictionaryPage onNavigate={onNavigate} />);
    second.unmount();
    await act(async () => resolve({ items: ITEMS }));
    let reject: (reason: unknown) => void = () => undefined;
    fetchSpy.mockReturnValueOnce(new Promise((_r, rj) => (reject = rj)) as never);
    const third = render(<CodeNameDictionaryPage onNavigate={onNavigate} />);
    third.unmount();
    await act(async () => reject(new Error('late')));
  });
});
