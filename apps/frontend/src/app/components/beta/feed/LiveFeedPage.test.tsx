/**
 * Live feed page: the design states (paused true/false, open none / first /
 * error) plus loading, error, stale, never-run, empty, tabs, filters and
 * URL presets. [Corpus: tests] [Corpus: ui-style] [Corpus: fr FR-090..FR-097]
 */

import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BetaApiError } from '@/utils/betaApi';
import { fetchLiveFeed } from '@/utils/liveFeedApi';
import { feedItem, feedItems, feedResponse } from '@/test/liveFeedFixtures';
import { LiveFeedPage } from './LiveFeedPage';

vi.mock('@/utils/liveFeedApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/liveFeedApi')>()),
  fetchLiveFeed: vi.fn(),
}));

const fetchMock = vi.mocked(fetchLiveFeed);

async function flush(ms = 0) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

async function renderPage() {
  const onNavigate = vi.fn();
  const onOpenResults = vi.fn();
  render(<LiveFeedPage onNavigate={onNavigate} onOpenResults={onOpenResults} />);
  await flush();
  return { onNavigate, onOpenResults };
}

function rows() {
  return screen.queryAllByTestId('feed-row');
}

function row(i: number): HTMLElement {
  return rows()[i] as HTMLElement;
}

function toggle(i: number): HTMLElement {
  return screen.getAllByTestId('feed-row-toggle')[i] as HTMLElement;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(Date.UTC(2026, 11, 18, 18, 4, 10)));
  fetchMock.mockReset();
  window.history.replaceState(null, '', '/live-feed');
});

afterEach(() => {
  vi.useRealTimers();
});

describe('LiveFeedPage design states', () => {
  it('paused=false, open=none: head, live status, verdict, six rows', async () => {
    fetchMock.mockResolvedValue(feedResponse());
    await renderPage();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Live feed Beta',
    );
    expect(screen.getByTestId('feed-sub')).toHaveTextContent(
      'Reports as they arrive, newest first. Times in UTC.',
    );
    const status = screen.getByTestId('feed-live-status');
    expect(status).toHaveAttribute('role', 'status');
    expect(status).toHaveTextContent('Live · updated 18:04:10');
    expect(screen.getByTestId('feed-pause')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('feed-pause')).toHaveTextContent('Pause');
    const verdict = screen.getByTestId('feed-verdict');
    expect(verdict).toHaveAttribute('data-tone', 'bad');
    expect(verdict).toHaveTextContent(
      'Last hour: 46 reports from 12 stations. 1 error',
    );
    expect(verdict).toHaveTextContent('1 received late · 2 with warnings');
    expect(rows()).toHaveLength(6);
    expect(screen.getByTestId('feed-count')).toHaveTextContent('Showing 6 of 10');
    expect(screen.getByTestId('feed-show-older')).toHaveTextContent('Show 4 older');
    expect(screen.queryByTestId('feed-row-detail')).toBeNull();
    expect(screen.getByTestId('feed-footer')).toHaveTextContent(
      'Updated from the 15-minute evaluation. Snapshot 18:00 UTC, 4 min old · open a row for the report text and timing · keeps the last 24 hours. Late means this app received the report after the window',
    );
    expect(screen.getByTestId('feed-search')).toHaveAttribute(
      'placeholder',
      'Station or type',
    );
    expect(
      screen.getByRole('searchbox', { name: 'Search stations' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('feed-tab-all')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('feed-tab-err')).toHaveTextContent('Errors (1)');
    expect(screen.getByTestId('feed-tab-warn')).toHaveTextContent('Warnings (1)');
    expect(screen.getByTestId('feed-tab-late')).toHaveTextContent('Late (1)');
  });

  it('draws the row parts: time, station, type, place, result mark and colour', async () => {
    fetchMock.mockResolvedValue(feedResponse());
    await renderPage();
    const first = row(0);
    const warn = row(2);
    expect(first).toHaveTextContent(
      '18:04TS00METARPiarco, Trinidad and Tobago✓ Converted',
    );
    expect(first.style.borderLeft).toContain('transparent');
    expect(within(warn).getByTestId('feed-row-result')).toHaveTextContent(
      '▲ 1 warning',
    );
    expect(within(warn).getByTestId('feed-row-result')).toHaveClass('bp-fg-warn');
    expect(warn.style.borderLeft).toContain('var(--warning-solid)');
    expect(toggle(0)).toHaveAttribute('aria-expanded', 'false');
    expect(toggle(0)).not.toHaveAttribute('aria-controls');
  });

  it('paused=true: Resume pressed and the paused status', async () => {
    fetchMock.mockResolvedValue(feedResponse());
    await renderPage();
    fireEvent.click(screen.getByTestId('feed-pause'));
    expect(screen.getByTestId('feed-pause')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('feed-pause')).toHaveTextContent('Resume');
    expect(screen.getByTestId('feed-live-status')).toHaveTextContent(
      'Paused · no new reports yet',
    );
    fireEvent.click(screen.getByTestId('feed-pause'));
    expect(screen.getByTestId('feed-live-status')).toHaveTextContent('Live · updated');
  });

  it('open=first: the detail shows the TAC, note, delay and actions', async () => {
    fetchMock.mockResolvedValue(feedResponse());
    const { onNavigate, onOpenResults } = await renderPage();
    fireEvent.click(toggle(0));
    expect(toggle(0)).toHaveAttribute('aria-expanded', 'true');
    expect(toggle(0)).toHaveAttribute('aria-controls', 'feed-det-r0');
    const detail = screen.getByTestId('feed-row-detail');
    expect(within(detail).getByTestId('feed-row-tac')).toHaveTextContent(
      'METAR TTPP 181800Z',
    );
    expect(within(detail).getByTestId('feed-row-note')).toHaveTextContent(
      'Converted with no notes.',
    );
    expect(within(detail).getByTestId('feed-row-delay')).toHaveTextContent(
      'Received 4 minutes after observation time (window: up to 6 minutes after)',
    );
    fireEvent.click(screen.getByTestId('feed-open-results'));
    expect(onOpenResults).toHaveBeenCalledWith(feedItems()[0]?.tac);
    fireEvent.click(screen.getByTestId('feed-station-health'));
    expect(onNavigate).toHaveBeenCalledWith('stations', '?station=TS00');
    fireEvent.click(toggle(0));
    expect(screen.queryByTestId('feed-row-detail')).toBeNull();
  });

  it('open=error: the error row reveals older rows and says why', async () => {
    fetchMock.mockResolvedValue(feedResponse());
    await renderPage();
    fireEvent.click(screen.getByTestId('feed-show-older'));
    expect(rows()).toHaveLength(10);
    expect(screen.queryByTestId('feed-show-older')).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const errRow = row(7);
    expect(errRow.style.borderLeft).toContain('var(--error-solid)');
    expect(within(errRow).getByTestId('feed-row-result')).toHaveTextContent('✕ Error');
    fireEvent.click(within(errRow).getByTestId('feed-row-toggle'));
    expect(within(errRow).getByTestId('feed-row-note')).toHaveTextContent(
      'Not converted. Wind group 100018G30KT is not in a recognised format.',
    );
    const late = row(6);
    expect(within(late).getByTestId('feed-row-late')).toHaveTextContent('▼ Late');
    fireEvent.click(within(row(8)).getByTestId('feed-row-toggle'));
    expect(within(row(8)).getByTestId('feed-row-delay')).toHaveTextContent(
      'Received 20 minutes before validity starts (window: 30 to 60 minutes before)',
    );
  });

  it('rows are native buttons, so Enter and Space toggle them', async () => {
    fetchMock.mockResolvedValue(feedResponse());
    await renderPage();
    const button = toggle(1);
    expect(button.tagName).toBe('BUTTON');
    expect(button).toHaveAttribute('type', 'button');
    button.focus();
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
  });
});

describe('LiveFeedPage freshness and states', () => {
  it('shows the loading state before the first answer', async () => {
    fetchMock.mockReturnValue(new Promise(() => undefined));
    await renderPage();
    expect(screen.getByTestId('feed-loading')).toHaveTextContent('Loading…');
    expect(screen.getByTestId('feed-live-status')).toHaveTextContent(/^Live$/);
    expect(screen.queryByTestId('feed-reports')).toBeNull();
  });

  it('shows the error state and loads again with Try again', async () => {
    fetchMock.mockRejectedValueOnce(new BetaApiError(0, 'no answer'));
    fetchMock.mockResolvedValue(feedResponse());
    await renderPage();
    expect(screen.getByTestId('feed-error')).toHaveTextContent(
      'Could not load this data. Check your connection and try again.',
    );
    expect(screen.queryByTestId('feed-loading')).toBeNull();
    fireEvent.click(screen.getByTestId('feed-retry'));
    expect(screen.getByTestId('feed-loading')).toBeInTheDocument();
    await flush();
    expect(screen.queryByTestId('feed-error')).toBeNull();
    expect(rows()).toHaveLength(6);
  });

  it('turns a non-Error failure into the error state', async () => {
    fetchMock.mockRejectedValue('boom');
    await renderPage();
    expect(screen.getByTestId('feed-error')).toBeInTheDocument();
  });

  it('warns when the snapshot is stale', async () => {
    fetchMock.mockResolvedValue(feedResponse({ stale: true, age_seconds: 1860 }));
    await renderPage();
    const verdict = screen.getByTestId('feed-verdict');
    expect(verdict).toHaveAttribute('data-tone', 'warn');
    expect(verdict).toHaveTextContent('The feed has not updated for 31 min');
    expect(screen.queryByTestId('feed-show-errors')).toBeNull();
    expect(screen.getByTestId('feed-footer')).toHaveTextContent('31 min old');
  });

  it('says no evaluation has run yet and keeps the retention marker', async () => {
    fetchMock.mockResolvedValue(
      feedResponse({
        computed_at: null,
        age_seconds: null,
        stale: true,
        retention_hours: 0,
        items: [],
        counts: { all: 0, err: 0, warn: 0, late: 0 },
      }),
    );
    await renderPage();
    expect(screen.getByTestId('feed-verdict')).toHaveTextContent(
      'No evaluation has run yet',
    );
    expect(screen.getByTestId('feed-empty')).toHaveTextContent(
      'No reports match these filters.',
    );
    expect(screen.getByTestId('feed-footer')).toHaveTextContent(
      '[confirm how far back the feed keeps reports]',
    );
    expect(screen.queryByTestId('feed-show-older')).toBeNull();
    expect(screen.getByTestId('feed-count')).toHaveTextContent('Showing 0 of 0');
  });

  it('says No errors in the ok tone', async () => {
    fetchMock.mockResolvedValue(
      feedResponse({
        last_hour: {
          reports: 46,
          stations: 12,
          errors: 0,
          warnings: 0,
          late: 1,
          capped: false,
        },
      }),
    );
    await renderPage();
    const verdict = screen.getByTestId('feed-verdict');
    expect(verdict).toHaveAttribute('data-tone', 'ok');
    expect(verdict).toHaveTextContent(
      'Last hour: 46 reports from 12 stations. No errors',
    );
    expect(verdict).toHaveTextContent('1 received late');
  });
});

describe('LiveFeedPage filters', () => {
  it('Show errors picks the Errors tab and asks the API for errors', async () => {
    fetchMock.mockResolvedValue(feedResponse());
    await renderPage();
    fireEvent.click(screen.getByTestId('feed-show-errors'));
    expect(screen.getByTestId('feed-tab-err')).toHaveAttribute('aria-pressed', 'true');
    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ result: 'err', offset: 0 }),
      expect.any(AbortSignal),
    );
  });

  it('tabs ask for warnings and late reports and keep old rows while loading', async () => {
    fetchMock.mockResolvedValueOnce(feedResponse());
    fetchMock.mockReturnValueOnce(new Promise(() => undefined));
    await renderPage();
    fireEvent.click(screen.getByTestId('feed-tab-warn'));
    await flush();
    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ result: 'warn' }),
      expect.any(AbortSignal),
    );
    expect(rows()).toHaveLength(6);
    expect(screen.queryByTestId('feed-empty')).toBeNull();
    fetchMock.mockResolvedValue(
      feedResponse({ items: [feedItem({ late: true })], total: 1 }),
    );
    fireEvent.click(screen.getByTestId('feed-tab-late'));
    await flush();
    expect(rows()).toHaveLength(1);
    expect(screen.getByTestId('feed-count')).toHaveTextContent('Showing 1 of 1');
  });

  it('debounces the search for 250 ms', async () => {
    fetchMock.mockResolvedValue(feedResponse());
    await renderPage();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByTestId('feed-search'), { target: { value: 'TT' } });
    fireEvent.change(screen.getByTestId('feed-search'), { target: { value: 'TTPP' } });
    await flush(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await flush(60);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ q: 'TTPP' }),
      expect.any(AbortSignal),
    );
  });

  it('presets the search and type from the URL, and the type can be cleared', async () => {
    window.history.replaceState(null, '', '/live-feed?station=ttpp&product=TAF');
    fetchMock.mockResolvedValue(feedResponse());
    await renderPage();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.objectContaining({ q: 'TTPP', product: 'TAF' }),
      expect.any(AbortSignal),
    );
    expect(screen.getByTestId('feed-search')).toHaveValue('TTPP');
    const clear = screen.getByTestId('feed-product-clear');
    expect(clear).toHaveTextContent('Type: TAF');
    expect(clear).toHaveAccessibleName('Clear the report type filter TAF');
    fireEvent.click(clear);
    await flush();
    expect(screen.queryByTestId('feed-product-clear')).toBeNull();
    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ product: '' }),
      expect.any(AbortSignal),
    );
  });
});
