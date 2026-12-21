/**
 * Live feed page: polling every 60 s, pause with a new-report count,
 * resume, offset paging, aborted requests and Copy TAC.
 * [Corpus: tests] [Corpus: fr FR-090..FR-097]
 */

import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { LiveFeedResponse } from '@/utils/liveFeedApi';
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
  const view = render(<LiveFeedPage onNavigate={vi.fn()} onOpenResults={vi.fn()} />);
  await flush();
  return view;
}

function ids() {
  return screen.queryAllByTestId('feed-row').map((row) => row.getAttribute('data-id'));
}

function deferred() {
  let resolve: (value: LiveFeedResponse) => void = () => undefined;
  let reject: (error: unknown) => void = () => undefined;
  const promise = new Promise<LiveFeedResponse>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function rowToggle(i: number): HTMLElement {
  return screen.getAllByTestId('feed-row-toggle')[i] as HTMLElement;
}

function setClipboard(writeText: () => Promise<void>) {
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: vi.fn(writeText) },
    configurable: true,
  });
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

const fresh = () => [feedItem({ id: 'n1' }), feedItem({ id: 'n2' }), ...feedItems()];

describe('LiveFeedPage polling', () => {
  it('polls every 60 s and puts new reports on top', async () => {
    fetchMock.mockResolvedValueOnce(feedResponse());
    fetchMock.mockResolvedValue(feedResponse({ items: fresh(), total: 12 }));
    await renderPage();
    await flush(59_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await flush(1_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(ids().slice(0, 3)).toEqual(['n1', 'n2', 'r0']);
    expect(screen.getByTestId('feed-live-status')).toHaveTextContent(
      'Live · updated 18:05:10',
    );
  });

  it('keeps the list while paused, counts new reports, and shows them on Resume', async () => {
    fetchMock.mockResolvedValueOnce(feedResponse());
    fetchMock.mockResolvedValueOnce(
      feedResponse({ items: [feedItem({ id: 'n1' }), ...feedItems()] }),
    );
    fetchMock.mockResolvedValue(feedResponse({ items: fresh(), total: 12 }));
    await renderPage();
    fireEvent.click(screen.getByTestId('feed-pause'));
    await flush(60_000);
    expect(screen.getByTestId('feed-live-status')).toHaveTextContent(
      'Paused · 1 new report waiting',
    );
    await flush(60_000);
    expect(screen.getByTestId('feed-live-status')).toHaveTextContent(
      'Paused · 2 new reports waiting',
    );
    expect(ids()[0]).toBe('r0');
    fireEvent.click(screen.getByTestId('feed-pause'));
    expect(ids().slice(0, 2)).toEqual(['n1', 'n2']);
    expect(screen.getByTestId('feed-live-status')).toHaveTextContent(
      'Live · updated 18:06:10',
    );
  });

  it('keeps the rows and shows Try again when a poll fails', async () => {
    fetchMock.mockResolvedValueOnce(feedResponse());
    fetchMock.mockRejectedValueOnce(new Error('down'));
    fetchMock.mockResolvedValue(feedResponse());
    await renderPage();
    await flush(60_000);
    expect(screen.getByTestId('feed-error')).toBeInTheDocument();
    expect(ids()).toHaveLength(6);
    await flush(60_000);
    expect(screen.queryByTestId('feed-error')).toBeNull();
  });

  it('ignores abort errors and answers of aborted requests', async () => {
    const second = deferred();
    fetchMock.mockResolvedValueOnce(feedResponse());
    fetchMock.mockReturnValueOnce(second.promise);
    fetchMock.mockRejectedValueOnce(new DOMException('Aborted', 'AbortError'));
    fetchMock.mockResolvedValue(
      feedResponse({ items: [feedItem({ id: 'x1' })], total: 1 }),
    );
    await renderPage();
    fireEvent.click(screen.getByTestId('feed-tab-err'));
    await flush();
    fireEvent.click(screen.getByTestId('feed-tab-warn'));
    await flush();
    expect(screen.queryByTestId('feed-error')).toBeNull();
    second.resolve(feedResponse({ items: [feedItem({ id: 'stale' })] }));
    await flush();
    expect(ids()[0]).toBe('r0');
    fireEvent.click(screen.getByTestId('feed-tab-late'));
    await flush();
    expect(ids()).toEqual(['x1']);
  });

  it('stops polling on unmount', async () => {
    fetchMock.mockResolvedValue(feedResponse());
    const view = await renderPage();
    view.unmount();
    await flush(120_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('LiveFeedPage paging', () => {
  const page = (prefix: string, n: number) =>
    Array.from({ length: n }, (_, i) => feedItem({ id: `${prefix}${i}` }));

  it('reveals the first page, then loads older pages by offset', async () => {
    fetchMock.mockResolvedValueOnce(feedResponse({ items: page('a', 50), total: 120 }));
    fetchMock.mockResolvedValueOnce(
      feedResponse({ items: [feedItem({ id: 'a49' }), ...page('b', 49)], total: 120 }),
    );
    fetchMock.mockResolvedValueOnce(feedResponse({ items: page('c', 20), total: 120 }));
    await renderPage();
    expect(screen.getByTestId('feed-show-older')).toHaveTextContent('Show 44 older');
    fireEvent.click(screen.getByTestId('feed-show-older'));
    expect(ids()).toHaveLength(50);
    expect(screen.getByTestId('feed-show-older')).toHaveTextContent('Show 50 older');
    fireEvent.click(screen.getByTestId('feed-show-older'));
    expect(screen.getByTestId('feed-show-older')).toBeDisabled();
    await flush();
    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ offset: 50, limit: 50 }),
      expect.any(AbortSignal),
    );
    expect(ids()).toHaveLength(99);
    expect(screen.getByTestId('feed-count')).toHaveTextContent('Showing 99 of 120');
    expect(screen.getByTestId('feed-show-older')).toHaveTextContent('Show 21 older');
    fireEvent.click(screen.getByTestId('feed-show-older'));
    await flush();
    expect(ids()).toHaveLength(119);
    fetchMock.mockRejectedValueOnce(new DOMException('Aborted', 'AbortError'));
    fireEvent.click(screen.getByTestId('feed-show-older'));
    await flush();
    expect(screen.queryByTestId('feed-error')).toBeNull();
  });

  it('shows the error when an older page fails, and ignores an aborted one', async () => {
    fetchMock.mockResolvedValueOnce(feedResponse({ items: page('a', 50), total: 120 }));
    fetchMock.mockRejectedValueOnce(new Error('down'));
    await renderPage();
    fireEvent.click(screen.getByTestId('feed-show-older'));
    fireEvent.click(screen.getByTestId('feed-show-older'));
    await flush();
    expect(screen.getByTestId('feed-error')).toBeInTheDocument();
    expect(screen.getByTestId('feed-show-older')).not.toBeDisabled();

    const older = deferred();
    fetchMock.mockReturnValueOnce(older.promise);
    fetchMock.mockRejectedValueOnce(new DOMException('Aborted', 'AbortError'));
    fetchMock.mockResolvedValue(feedResponse({ items: page('a', 50), total: 120 }));
    fireEvent.click(screen.getByTestId('feed-show-older'));
    fireEvent.click(screen.getByTestId('feed-tab-late'));
    await flush();
    older.resolve(feedResponse({ items: page('z', 5) }));
    await flush();
    expect(ids().some((id) => id?.startsWith('z'))).toBe(false);
    fireEvent.click(screen.getByTestId('feed-show-older'));
    fireEvent.click(screen.getByTestId('feed-show-older'));
    await flush();
    expect(screen.getByTestId('feed-show-older')).not.toBeDisabled();
  });
});

describe('LiveFeedPage Copy TAC', () => {
  it('says the text was copied', async () => {
    setClipboard(() => Promise.resolve());
    fetchMock.mockResolvedValue(feedResponse());
    await renderPage();
    fireEvent.click(rowToggle(0));
    expect(screen.getByTestId('feed-copy-status')).toHaveTextContent('');
    fireEvent.click(screen.getByTestId('feed-copy-tac'));
    await flush();
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(feedItems()[0]?.tac);
    expect(screen.getByTestId('feed-copy-status')).toHaveTextContent(
      'Report text copied.',
    );
    expect(screen.getByTestId('feed-copy-status')).toHaveAttribute('role', 'status');
  });

  it('says how to copy by hand when the clipboard is blocked', async () => {
    setClipboard(() => Promise.reject(new Error('blocked')));
    fetchMock.mockResolvedValue(feedResponse());
    await renderPage();
    fireEvent.click(rowToggle(0));
    fireEvent.click(screen.getByTestId('feed-copy-tac'));
    await flush();
    expect(screen.getByTestId('feed-copy-status')).toHaveTextContent(
      'Could not copy. Select the report text and copy it by hand.',
    );
    expect(screen.getByTestId('feed-copy-status')).toHaveClass('bp-err');
  });
});
