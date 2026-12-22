/**
 * Station drill-down decode hook (F9).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const decodeTac = vi.hoisted(() =>
  vi.fn().mockResolvedValue({
    product: 'METAR',
    segments: [],
    residuals: [],
    summary: 'ok',
  }),
);

vi.mock('@/utils/api', () => ({
  decodeTac,
}));

import { useLiveMapStationDecode } from './useLiveMapStationDecode';

describe('useLiveMapStationDecode', () => {
  beforeEach(() => {
    decodeTac.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('skips fetch when disabled or inputs empty', () => {
    const { rerender } = renderHook(
      ({ enabled, tac, product }) => useLiveMapStationDecode(tac, product, enabled),
      { initialProps: { enabled: false, tac: 'METAR X', product: 'metar' } },
    );
    expect(decodeTac).not.toHaveBeenCalled();
    rerender({ enabled: true, tac: '  ', product: 'metar' });
    expect(decodeTac).not.toHaveBeenCalled();
  });

  it('success: decodes when enabled', async () => {
    const { result } = renderHook(() =>
      useLiveMapStationDecode('METAR KJFK', 'metar', true),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.result?.summary).toBe('ok');
    expect(decodeTac).toHaveBeenCalledWith(
      expect.objectContaining({ manualText: 'METAR KJFK', product: 'metar' }),
    );
  });

  it('failure: surfaces decode errors', async () => {
    decodeTac.mockRejectedValueOnce('upstream');
    const { result: loose } = renderHook(() =>
      useLiveMapStationDecode('METAR BAD', 'metar', true),
    );
    await waitFor(() => expect(loose.current.error).toBe('Decode failed'));

    decodeTac.mockRejectedValueOnce(new Error('upstream'));
    const { result } = renderHook(() =>
      useLiveMapStationDecode('METAR BAD', 'metar', true),
    );
    await waitFor(() => expect(result.current.error).toBe('upstream'));
  });

  it('validation: ignores abort on unmount', async () => {
    let reject: (reason: unknown) => void = () => {};
    decodeTac.mockImplementationOnce(
      () =>
        new Promise((_, rej) => {
          reject = rej;
        }),
    );
    const { unmount } = renderHook(() =>
      useLiveMapStationDecode('METAR KJFK', 'metar', true),
    );
    unmount();
    reject(new DOMException('aborted', 'AbortError'));
    await Promise.resolve();
    expect(decodeTac).toHaveBeenCalled();
  });
});
