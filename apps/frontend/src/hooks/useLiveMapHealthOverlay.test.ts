/**
 * Health overlay hook (F37 / F39).
 */

import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/utils/liveMapHealthGrade', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/liveMapHealthGrade')>();
  return { ...actual, fetchHealthOverlay: vi.fn() };
});

import { fetchHealthOverlay } from '@/utils/liveMapHealthGrade';
import { useLiveMapHealthOverlay } from './useLiveMapHealthOverlay';

const mockedFetch = vi.mocked(fetchHealthOverlay);

describe('useLiveMapHealthOverlay', () => {
  it('stays idle while off and loads entries when on', async () => {
    const entries = new Map([
      [
        'TTPP',
        {
          icao: 'TTPP',
          grade: 'A',
          metarAvailabilityNumerator: 6,
          metarAvailabilityDenominator: 6,
        },
      ],
    ]);
    mockedFetch.mockResolvedValue(entries);
    const { result, rerender } = renderHook(
      ({ enabled, icaos }: { enabled: boolean; icaos: string[] }) =>
        useLiveMapHealthOverlay(enabled, icaos),
      { initialProps: { enabled: false, icaos: ['TTPP'] } },
    );
    expect(result.current.entries).toBeUndefined();
    expect(mockedFetch).not.toHaveBeenCalled();
    rerender({ enabled: true, icaos: ['ttpp', 'TTPP'] });
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.entries).toBe(entries));
    expect(result.current.loading).toBe(false);
    expect(mockedFetch).toHaveBeenCalledWith(['TTPP'], expect.any(AbortSignal));
  });

  it('returns an empty map for an empty view and flags fetch errors', async () => {
    const { result, rerender } = renderHook(
      ({ enabled, icaos }: { enabled: boolean; icaos: string[] }) =>
        useLiveMapHealthOverlay(enabled, icaos),
      { initialProps: { enabled: true, icaos: [] as string[] } },
    );
    expect(result.current.entries?.size).toBe(0);
    mockedFetch.mockRejectedValueOnce(new Error('boom'));
    rerender({ enabled: true, icaos: ['MZBZ'] });
    await waitFor(() => expect(result.current.error).toBe(true));
    expect(result.current.loading).toBe(false);
  });

  it('ignores an aborted fetch when the station set changes', async () => {
    let reject: (reason: unknown) => void = () => undefined;
    mockedFetch.mockImplementationOnce(
      () =>
        new Promise((_, rejectPromise) => {
          reject = rejectPromise;
        }),
    );
    mockedFetch.mockResolvedValueOnce(new Map());
    const { result, rerender } = renderHook(
      ({ icaos }: { icaos: string[] }) => useLiveMapHealthOverlay(true, icaos),
      { initialProps: { icaos: ['TTPP'] } },
    );
    rerender({ icaos: ['MZBZ'] });
    reject(new DOMException('aborted', 'AbortError'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe(false);
  });
});
