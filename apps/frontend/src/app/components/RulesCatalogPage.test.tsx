/**
 * Rule catalogs page: groups, search, filters, sort, rule detail with
 * examples, standard and hits, deep link from Convert, load failures.
 * [Corpus: fr FR-044] [Corpus: tests TC-UIR3-RULES]
 */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as api from '@/utils/api';
import * as hits from '@/utils/ruleHits';
import * as analytics from '@/utils/usageAnalytics';
import { RulesCatalogPage } from './RulesCatalogPage';

const ISSUES = [
  {
    code: 'AIRPORT_ICAO',
    severity: 'error',
    message_template: 'Station not in the directory. Check the indicator.',
    family: 'iwxxm',
    product: null,
    source_access: 'paywall',
    source_name: 'ICAO Annex 3',
    source_url: 'https://store.icao.int/',
    example_pass: 'METAR TTPP 021200Z 09010KT 9999 SCT018 28/24 Q1012=',
    example_pass_why: 'TTPP is a known airport.',
    example_fail: 'METAR ZZZZ 021200Z 09010KT 9999 SCT018 28/24 Q1012=',
    example_fail_why: 'ZZZZ is not in the directory.',
  },
  {
    code: 'CLOUD_HEIGHT',
    severity: 'warning',
    message_template: 'Cloud height is odd.',
    family: 'lint',
    product: 'TAF',
    source_access: 'public',
    source_name: 'WMO No. 306',
    source_url: null,
  },
  {
    code: 'AMD_PRESENT',
    severity: 'info',
    message_template: 'Report is an amendment.',
    family: 'lint',
    product: null,
    source_access: null,
    source_id: null,
  },
];

const onNavigate = vi.fn();
const group = (level: string) => screen.getByTestId(`rules-group-${level}`);
const head = (level: string) => within(group(level)).getAllByRole('button')[0]!;

describe('RulesCatalogPage', () => {
  let issues: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    onNavigate.mockClear();
    issues = vi
      .spyOn(api, 'fetchLintIssueCatalog')
      .mockResolvedValue({ issues: ISSUES } as never);
    vi.spyOn(hits, 'loadRuleHits').mockResolvedValue({
      AIRPORT_ICAO: 1,
      CLOUD_HEIGHT: 3,
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it('shows the three level groups with counts and hints, closed', async () => {
    render(<RulesCatalogPage onNavigate={onNavigate} />);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Rule catalogs' }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText('1 rule. Each one blocks conversion.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('1 rule. The report converts, but check it.'),
    ).toBeInTheDocument();
    expect(screen.getByText('1 rule. For information only.')).toBeInTheDocument();
    expect(head('error')).toHaveAttribute('aria-expanded', 'false');
    expect(
      screen.getByRole('link', { name: 'Open an issue on GitHub' }),
    ).toHaveAttribute('href', expect.stringContaining('/issues/new'));
  });

  it('opens a group and a rule with examples, standard, access tip and hits', async () => {
    const user = userEvent.setup();
    render(<RulesCatalogPage onNavigate={onNavigate} accessToken="tok" />);
    await screen.findByText('1 rule. Each one blocks conversion.');
    expect(hits.loadRuleHits).toHaveBeenCalledWith('tok');
    await user.click(head('error'));
    const entry = screen.getByTestId('lint-validation-catalog-entry-AIRPORT_ICAO');
    const row = within(entry).getByRole('button');
    expect(row).toHaveTextContent('AIRPORT_ICAOStation not in the directory');
    await user.click(row);
    const detail = screen.getByTestId('lint-validation-catalog-detail');
    expect(within(detail).getByTestId('rule-example-pass')).toHaveTextContent(
      'METAR TTPP',
    );
    expect(within(detail).getByTestId('rule-example-fail')).toHaveTextContent(
      'ZZZZ is not in the directory.',
    );
    expect(detail).toHaveTextContent(
      'Conversion stops. Fix the report and convert again.',
    );
    expect(detail).toHaveTextContent('IWXXM validation');
    expect(within(detail).getByRole('link', { name: 'ICAO Annex 3' })).toHaveAttribute(
      'href',
      'https://store.icao.int/',
    );
    expect(
      within(detail).getByRole('button', { name: /\(paid\).*sold by its publisher/ }),
    ).toBeInTheDocument();
    expect(within(detail).getByTestId('rule-hits')).toHaveTextContent(
      '1 report hit this rule · Show in History',
    );
    await user.click(within(detail).getByRole('link', { name: 'Show in History' }));
    expect(onNavigate).toHaveBeenCalledWith('history');
    await user.click(row);
    expect(screen.queryByTestId('lint-validation-catalog-detail')).toBeNull();
  });

  it('shows open standards, unrecorded standards, packaged examples and zero hits', async () => {
    const user = userEvent.setup();
    render(<RulesCatalogPage onNavigate={onNavigate} />);
    await screen.findByText('1 rule. For information only.');
    await user.click(head('warning'));
    await user.click(
      within(
        screen.getByTestId('lint-validation-catalog-entry-CLOUD_HEIGHT'),
      ).getByRole('button'),
    );
    expect(screen.getByTestId('lint-validation-catalog-detail')).toHaveTextContent(
      'WMO No. 306 (free to read)',
    );
    expect(screen.getByTestId('rule-hits')).toHaveTextContent(
      '3 reports hit this rule',
    );
    expect(screen.getByTestId('rule-example-pass')).toHaveTextContent(
      'No checked example yet.',
    );
    await user.click(head('info'));
    await user.click(
      within(screen.getByTestId('lint-validation-catalog-entry-AMD_PRESENT')).getByRole(
        'button',
      ),
    );
    const detail = screen.getByTestId('lint-validation-catalog-detail');
    expect(detail).toHaveTextContent('Not recorded');
    expect(within(detail).getByTestId('rule-example-fail')).toHaveTextContent(
      'No checked example yet.',
    );
    expect(screen.getByTestId('rule-hits')).toHaveTextContent(
      'None have hit this rule',
    );
  });

  it('searches by code or words and counts the search once', async () => {
    const user = userEvent.setup();
    const track = vi.spyOn(analytics, 'trackUsage').mockReturnValue(true);
    render(<RulesCatalogPage onNavigate={onNavigate} />);
    await screen.findByText('1 rule. Each one blocks conversion.');
    await user.type(screen.getByTestId('lint-validation-catalog-search'), 'cloud');
    expect(
      screen.getByText('1 rule. The report converts, but check it.'),
    ).toBeInTheDocument();
    expect(
      within(group('error')).getByText('None match these filters.'),
    ).toBeInTheDocument();
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith('catalog_search', '/rule-catalogs');
    await user.click(head('error'));
    expect(
      within(group('error')).getByText('No errors match these filters.'),
    ).toBeInTheDocument();
    await user.clear(screen.getByTestId('lint-validation-catalog-search'));
    await user.type(
      screen.getByTestId('lint-validation-catalog-search'),
      '"><img src=x onerror=alert(1)>',
    );
    expect(document.querySelector('img')).toBeNull();
    await user.click(head('warning'));
    expect(
      within(group('warning')).getByText('No warnings match these filters.'),
    ).toBeInTheDocument();
    await user.click(head('info'));
    expect(
      within(group('info')).getByText('No info notes match these filters.'),
    ).toBeInTheDocument();
  });

  it('filters by product, family, access and sorts', async () => {
    const user = userEvent.setup();
    render(<RulesCatalogPage onNavigate={onNavigate} />);
    await screen.findByText('1 rule. Each one blocks conversion.');
    const toggle = screen.getByTestId('rules-filters-toggle');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await user.selectOptions(screen.getByLabelText('Product'), 'METAR');
    expect(screen.getByText('None match these filters.')).toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Product'), 'All');
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Access' }),
      'Paywall',
    );
    expect(screen.getByText('1 rule. Each one blocks conversion.')).toBeInTheDocument();
    expect(screen.getAllByText('None match these filters.')).toHaveLength(2);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Access' }), 'All');
    await user.selectOptions(screen.getByLabelText('Sort'), 'Level');
    await user.selectOptions(
      screen.getByTestId('lint-validation-catalog-family-filter'),
      'lint',
    );
    expect(screen.getAllByText('None match these filters.')).toHaveLength(1);
    await user.click(toggle);
    expect(screen.queryByTestId('rules-filters')).toBeNull();
  });

  it('loads the conversion catalog when that family is picked', async () => {
    const user = userEvent.setup();
    const rule = vi.spyOn(api, 'fetchRuleCatalog').mockResolvedValue({
      family: 'conversion',
      items: [{ id: 'au_bom', title: 'au_bom', summary: 'BOM profile.' }],
    } as never);
    render(<RulesCatalogPage onNavigate={onNavigate} />);
    await screen.findByText('1 rule. Each one blocks conversion.');
    await user.click(screen.getByTestId('rules-filters-toggle'));
    await user.selectOptions(
      screen.getByTestId('lint-validation-catalog-family-filter'),
      'conversion',
    );
    await waitFor(() => expect(rule).toHaveBeenCalledWith({ family: 'conversion' }));
    expect(
      await screen.findByText('1 rule. For information only.'),
    ).toBeInTheDocument();
    rule.mockResolvedValueOnce({ family: 'decoding' } as never);
    await user.selectOptions(
      screen.getByTestId('lint-validation-catalog-family-filter'),
      'decoding',
    );
    await waitFor(() =>
      expect(screen.getAllByText('None match these filters.')).toHaveLength(3),
    );
  });

  it('opens the group and rule of a code from Convert, with the family set', async () => {
    const handled = vi.fn();
    const scroll = vi
      .spyOn(HTMLElement.prototype, 'scrollIntoView')
      .mockImplementation(() => undefined);
    render(
      <RulesCatalogPage
        onNavigate={onNavigate}
        focusCode="CLOUD_HEIGHT"
        initialFamily="lint"
        onFocusHandled={handled}
      />,
    );
    await waitFor(() => expect(handled).toHaveBeenCalledTimes(1));
    expect(head('warning')).toHaveAttribute('aria-expanded', 'true');
    expect(
      screen.getByTestId('lint-validation-catalog-entry-CLOUD_HEIGHT'),
    ).toHaveAttribute('data-highlighted', 'true');
    expect(screen.getByTestId('lint-validation-catalog-detail')).toBeInTheDocument();
    expect(screen.getByTestId('rules-filters')).toBeInTheDocument();
    await waitFor(() => expect(scroll).toHaveBeenCalled());
  });

  it('handles an unknown focus code without opening anything', async () => {
    const handled = vi.fn();
    render(<RulesCatalogPage onNavigate={onNavigate} focusCode="NOPE" />);
    await waitFor(() => expect(handled).not.toHaveBeenCalled());
    await screen.findByText('1 rule. Each one blocks conversion.');
    expect(head('error')).toHaveAttribute('aria-expanded', 'false');
  });

  it('says when the rules cannot be loaded, and retries', async () => {
    const user = userEvent.setup();
    issues.mockRejectedValueOnce(new Error('down'));
    render(<RulesCatalogPage onNavigate={onNavigate} />);
    expect(screen.getByText('Loading rules…')).toBeInTheDocument();
    expect(screen.queryByTestId('rules-group-error')).toBeNull();
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be loaded');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByText('1 rule. Each one blocks conversion.'),
    ).toBeInTheDocument();
  });

  it('ignores answers after the page closed', async () => {
    let resolve: (value: unknown) => void = () => undefined;
    issues.mockReturnValueOnce(new Promise((r) => (resolve = r)) as never);
    vi.mocked(hits.loadRuleHits).mockReturnValueOnce(new Promise(() => undefined));
    const { unmount } = render(<RulesCatalogPage onNavigate={onNavigate} />);
    unmount();
    await act(async () => resolve({ issues: ISSUES }));
    let reject: (reason: unknown) => void = () => undefined;
    issues.mockReturnValueOnce(new Promise((_r, rj) => (reject = rj)) as never);
    const second = render(<RulesCatalogPage onNavigate={onNavigate} />);
    second.unmount();
    await act(async () => reject(new Error('late')));
  });
});
