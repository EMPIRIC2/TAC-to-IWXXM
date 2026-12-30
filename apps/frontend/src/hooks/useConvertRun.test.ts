/**
 * Run hook edges: a step that throws something that is not an Error, and a
 * cancel that lands while the last answer arrives.
 * [Corpus: fr FR-086] [Corpus: tests TC-UIR-227]
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { sampleReport } from '@/test/workSamples';
import { historyBackend } from '@/utils/historyBackend';
import { getWorkState, resetWorkStore, setWorkState } from '@/utils/workStore';
import { outputNameFor, useConvertRun, type RunJob } from './useConvertRun';

const JOB: RunJob = {
  index: 0,
  tac: 'METAR TTPP=',
  product: 'METAR',
  keepRemarks: true,
  outputName: 'METARTTP',
};

const flow = vi.hoisted(() => ({ convertReport: vi.fn(), validateReport: vi.fn() }));
vi.mock('@/utils/convertFlow', async (original) => ({
  ...(await original<typeof import('@/utils/convertFlow')>()),
  convertReport: flow.convertReport,
  validateReport: flow.validateReport,
}));
const toasts = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  message: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: toasts }));

beforeEach(() => {
  setWorkState({ draft: JOB.tac });
});
afterEach(() => {
  resetWorkStore();
  toasts.error.mockClear();
  toasts.message.mockClear();
  flow.convertReport.mockReset();
  flow.validateReport.mockReset();
});

describe('useConvertRun', () => {
  it('names output files from the choice or the report', () => {
    expect(outputNameFor('METAR TTPP 111800Z=', '', 0, 1)).toBe('METARTTP');
    expect(outputNameFor('x', ' NAME ', 1, 3)).toBe('NAME_2');
  });

  it('shows a plain failure message when a step throws something odd', async () => {
    flow.convertReport.mockRejectedValueOnce('odd');
    const { result } = renderHook(() =>
      useConvertRun(historyBackend(undefined), undefined),
    );
    await act(() => result.current.run([JOB]));
    // Not one of our errors: plain words, never the raw JavaScript text (ADV-FE-06).
    expect(toasts.error).toHaveBeenCalledWith(
      'The service sent an answer the page could not read. Try again.',
    );
    expect(result.current.error).toBe(
      'The service sent an answer the page could not read. Try again.',
    );
    expect(result.current.phase).toBe('idle');
  });

  it('ignores a second run while one is going', async () => {
    let finish: () => void = () => undefined;
    flow.convertReport.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({ ...sampleReport('y') });
        }),
    );
    const { result } = renderHook(() =>
      useConvertRun(historyBackend(undefined), undefined),
    );
    let first: Promise<void> = Promise.resolve();
    act(() => {
      first = result.current.run([JOB]);
    });
    await act(() => result.current.run([JOB]));
    expect(flow.convertReport).toHaveBeenCalledTimes(1);
    finish();
    await act(() => first);
    expect(getWorkState().reports).toHaveLength(1);
  });

  it('stops when the operator cancelled while the last answer arrived', async () => {
    let cancel: () => void = () => undefined;
    flow.convertReport.mockImplementationOnce(async () => {
      cancel();
      return { ...sampleReport('x') };
    });
    const { result } = renderHook(() =>
      useConvertRun(historyBackend(undefined), undefined),
    );
    cancel = result.current.cancel;
    await act(() => result.current.run([JOB]));
    expect(toasts.message).toHaveBeenCalledWith('Stopped. Finished reports are kept.');
    expect(getWorkState().reports).toHaveLength(0);
  });

  it('stops the run quietly when the page goes away mid-run (ADV-FE-03)', async () => {
    let signal: AbortSignal | undefined;
    let finish: () => void = () => undefined;
    flow.convertReport.mockImplementationOnce(
      (_job: unknown, extra: { signal: AbortSignal }) =>
        new Promise((resolve) => {
          signal = extra.signal;
          finish = () => resolve({ ...sampleReport('z') });
        }),
    );
    const { result, unmount } = renderHook(() =>
      useConvertRun(historyBackend(undefined), undefined),
    );
    let first: Promise<void> = Promise.resolve();
    act(() => {
      first = result.current.run([JOB]);
    });
    unmount();
    expect(signal?.aborted).toBe(true);
    finish();
    await first;
    expect(getWorkState().reports).toHaveLength(0);
    expect(toasts.message).not.toHaveBeenCalled();
  });

  it('validates once when Validate is pressed twice quickly', async () => {
    const validate = vi.fn(() => new Promise<never>(() => undefined));
    flow.validateReport.mockImplementation(validate);
    const { result } = renderHook(() =>
      useConvertRun(historyBackend(undefined), undefined),
    );
    act(() => {
      void result.current.validate([sampleReport('v')]);
      void result.current.validate([sampleReport('v')]);
    });
    expect(validate).toHaveBeenCalledTimes(1);
  });

  it('leaves the files that are left when the page goes away during Validate', async () => {
    let finish: () => void = () => undefined;
    flow.validateReport.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({ ...sampleReport('v').validation, decoded: [] });
        }),
    );
    const { result, unmount } = renderHook(() =>
      useConvertRun(historyBackend(undefined), undefined),
    );
    let all: Promise<void> = Promise.resolve();
    act(() => {
      all = result.current.validate([sampleReport('a'), sampleReport('b')]);
    });
    unmount();
    finish();
    await all;
    expect(flow.validateReport).toHaveBeenCalledTimes(1);
  });
});
