/**
 * Live feed page: regression tests for the review findings (422 keeps the
 * toolbar, search hint, focus after "Show N older", unknown times, the
 * "Not updating" status, odd JSON, encoded links and long strings).
 * [Corpus: tests] [Corpus: ui-style] [Corpus: fr FR-090..FR-097]
 */

import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BetaApiError } from '@/utils/betaApi';
import { fetchLiveFeed } from '@/utils/liveFeedApi';
import { normalizeLiveFeed } from '@/utils/liveFeedNormalize';
import { LIVE_FEED_POLL_MS } from '@/utils/liveFeedRows';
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
  render(<LiveFeedPage onNavigate={onNavigate} onOpenResults={vi.fn()} />);
  await flush();
  return onNavigate;
}

function toggles(): HTMLElement[] {
  return screen.getAllByTestId('feed-row-toggle');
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

describe('LiveFeedPage review findings', () => {
  it('M8 a 422 keeps the toolbar, says why, and Clear filters resets', async () => {
    window.history.replaceState(null, '', '/live-feed?station=TTPP&product=TAF');
    fetchMock.mockRejectedValueOnce(new BetaApiError(422, 'bad search'));
    fetchMock.mockResolvedValue(feedResponse());
    await renderPage();
    expect(screen.getByTestId('feed-search')).toHaveValue('TTPP');
    expect(screen.getByTestId('feed-invalid')).toHaveTextContent(
      'These filters are not valid: bad search',
    );
    expect(screen.queryByTestId('feed-error')).toBeNull();
    expect(screen.queryAllByTestId('feed-row')).toHaveLength(0);
    expect(screen.queryByTestId('feed-empty')).toBeNull();
    expect(screen.getByTestId('feed-count')).toHaveTextContent('Showing 0 of 0');
    fireEvent.click(screen.getByTestId('feed-clear-filters'));
    await flush();
    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ q: '', product: '', result: '' }),
      expect.any(AbortSignal),
    );
    expect(screen.getByTestId('feed-search')).toHaveValue('');
    expect(screen.queryByTestId('feed-product-clear')).toBeNull();
    expect(screen.queryByTestId('feed-invalid')).toBeNull();
    expect(screen.queryAllByTestId('feed-row')).toHaveLength(6);
  });

  it('M8 a 422 after data hides the old rows', async () => {
    fetchMock.mockResolvedValueOnce(feedResponse());
    fetchMock.mockRejectedValueOnce(new BetaApiError(422, 'bad tab'));
    await renderPage();
    fireEvent.click(screen.getByTestId('feed-tab-late'));
    await flush();
    expect(screen.getByTestId('feed-invalid')).toBeInTheDocument();
    expect(screen.queryAllByTestId('feed-row')).toHaveLength(0);
    expect(screen.queryByTestId('feed-show-older')).toBeNull();
    expect(screen.getByTestId('feed-verdict')).toBeInTheDocument();
  });

  it('M8 search characters the API refuses are stripped, with a hint', async () => {
    fetchMock.mockResolvedValue(feedResponse());
    await renderPage();
    const search = screen.getByTestId('feed-search');
    expect(search).toHaveAttribute('maxLength', '32');
    expect(screen.queryByTestId('feed-search-hint')).toBeNull();
    fireEvent.change(search, { target: { value: 'TT<PP' } });
    await flush(300);
    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ q: 'TTPP' }),
      expect.any(AbortSignal),
    );
    expect(screen.getByTestId('feed-search-hint')).toHaveTextContent(
      'Search uses letters, digits and spaces only.',
    );
    expect(search).toHaveAttribute('aria-describedby', 'feed-search-hint');
  });

  it('L1 Show N older moves focus to the first newly shown row', async () => {
    fetchMock.mockResolvedValue(feedResponse());
    await renderPage();
    screen.getByTestId('feed-show-older').focus();
    fireEvent.click(screen.getByTestId('feed-show-older'));
    await flush();
    expect(document.activeElement).toBe(toggles()[6]);
  });

  it('L1 Show N older focuses the first row of a newly loaded page', async () => {
    const first = feedItems().slice(0, 6);
    fetchMock.mockResolvedValueOnce(feedResponse({ items: first, total: 8 }));
    fetchMock.mockResolvedValueOnce(
      feedResponse({ items: feedItems('o').slice(0, 2), total: 8 }),
    );
    await renderPage();
    fireEvent.click(screen.getByTestId('feed-show-older'));
    await flush();
    expect(toggles()).toHaveLength(8);
    expect(document.activeElement).toBe(toggles()[6]);
  });

  it('L6 a null or invalid time shows a dash read as time unknown', async () => {
    fetchMock.mockResolvedValue(
      feedResponse({
        items: [
          feedItem({ id: 'a', time: '' }),
          feedItem({ id: 'b', time: 'not-a-date' }),
        ],
      }),
    );
    await renderPage();
    for (const cell of screen.getAllByTestId('feed-row-time')) {
      expect(cell).toHaveTextContent('—time unknown');
      expect(cell).not.toHaveTextContent('00:00');
      expect(cell).not.toHaveTextContent('not-a-date');
      expect(within(cell).getByText('—')).toHaveAttribute('aria-hidden', 'true');
    }
  });

  it('L7 the status says Not updating while the last poll failed', async () => {
    fetchMock.mockResolvedValueOnce(feedResponse());
    fetchMock.mockRejectedValueOnce(new BetaApiError(0, 'no answer'));
    fetchMock.mockResolvedValue(feedResponse());
    await renderPage();
    const status = screen.getByTestId('feed-live-status');
    expect(status).toHaveTextContent('Live · updated');
    await flush(LIVE_FEED_POLL_MS);
    expect(status).toHaveTextContent('Not updating');
    expect(status).toHaveAttribute('data-failed', 'true');
    expect(status.style.color).toBe('var(--warning-text)');
    expect(screen.getByTestId('feed-error')).toBeInTheDocument();
    await flush(LIVE_FEED_POLL_MS);
    expect(status).toHaveTextContent('Live · updated');
  });

  it('M10 odd JSON renders without a crash', async () => {
    fetchMock.mockResolvedValue(
      normalizeLiveFeed({
        last_hour: null,
        counts: null,
        items: [{ id: 'a', time: null, station: null, issues: null }, null],
      }),
    );
    await renderPage();
    expect(screen.getAllByTestId('feed-row')).toHaveLength(2);
    expect(screen.getByTestId('feed-verdict')).toHaveTextContent(
      'No evaluation has run yet',
    );
    fireEvent.click(toggles()[0] as HTMLElement);
    expect(screen.getByTestId('feed-row-detail')).toBeInTheDocument();
  });

  it('L12 the Station health link encodes the station', async () => {
    fetchMock.mockResolvedValue(
      feedResponse({ items: [feedItem({ id: 'a', station: 'T&P?' })], total: 1 }),
    );
    const onNavigate = await renderPage();
    fireEvent.click(toggles()[0] as HTMLElement);
    fireEvent.click(screen.getByTestId('feed-station-health'));
    expect(onNavigate).toHaveBeenCalledWith('stations', '?station=T%26P%3F');
  });

  it('L4 long unbroken issue text and TAC wrap inside the row', async () => {
    const long = 'X'.repeat(5000);
    fetchMock.mockResolvedValue(
      feedResponse({
        items: [feedItem({ id: 'a', result: 'err', issues: [long], tac: long })],
        total: 1,
      }),
    );
    await renderPage();
    fireEvent.click(toggles()[0] as HTMLElement);
    expect(screen.getByTestId('feed-row-note').style.overflowWrap).toBe('anywhere');
    expect(screen.getByTestId('feed-row-tac').style.overflowWrap).toBe('anywhere');
    expect(screen.getByTestId('feed-row-detail').style.minWidth).toBe('0px');
    expect(screen.getByTestId('feed-row').style.minWidth).toBe('0px');
  });

  it('Lead-6 shown count, total and Show N older follow one rule', async () => {
    const page = Array.from({ length: 50 }, (_, i) => feedItem({ id: `p${i}` }));
    fetchMock.mockResolvedValue(feedResponse({ items: page, total: 500 }));
    await renderPage();
    expect(screen.getByTestId('feed-count')).toHaveTextContent('Showing 6 of 500');
    expect(screen.getByTestId('feed-show-older')).toHaveTextContent('Show 44 older');
    fireEvent.click(screen.getByTestId('feed-show-older'));
    await flush();
    expect(screen.getByTestId('feed-count')).toHaveTextContent('Showing 50 of 500');
    expect(screen.getByTestId('feed-show-older')).toHaveTextContent('Show 50 older');
  });

  it('Lead-14 Pause and Resume keep the outline button look', async () => {
    fetchMock.mockResolvedValue(feedResponse());
    await renderPage();
    const button = screen.getByTestId('feed-pause');
    const outline = () => {
      expect(button).toHaveClass('bg-card', 'text-primary', 'hover:bg-card');
      expect(button).not.toHaveClass('bg-primary', 'hover:bg-primary');
    };
    outline();
    fireEvent.click(button);
    expect(button).toHaveTextContent('Resume');
    outline();
  });

  it('Lead-19 the row shows the place as Name, Country when the API sends it', async () => {
    fetchMock.mockResolvedValue(
      feedResponse({
        items: [feedItem({ id: 'a', place: 'Piarco, Trinidad and Tobago' })],
        total: 1,
      }),
    );
    await renderPage();
    expect(screen.getByTestId('feed-row')).toHaveTextContent(
      'Piarco, Trinidad and Tobago',
    );
  });
});
