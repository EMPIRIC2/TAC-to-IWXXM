/**
 * TC-UFB-044 — checks run after a pause, and an old answer is never used.
 * [Corpus: tests TC-UFB-044] [Corpus: fr FR-109]
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { installFormApi } from '@/test/formApiFake';
import { jsonResponse, sentBody } from '@/test/workApiFake';
import { CHECK_DELAY_MS, useFieldChecks } from './useFieldChecks';

const GOOD = 'METAR TTPP 241200Z FEW018=';
const BAD = 'METAR TTPP 241200Z FEW01=';

/** Run the hook, and let time pass. */
function start(tac: string, product = 'METAR') {
  return renderHook((props) => useFieldChecks(props.product, props.tac), {
    initialProps: { tac, product },
  });
}
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('AC14 when checks run', () => {
  it('waits half a second after the last change, then asks twice', async () => {
    const fetchMock = installFormApi();
    const { result, rerender } = start(GOOD);
    await pass(CHECK_DELAY_MS - 1);
    rerender({ tac: BAD, product: 'METAR' });
    await pass(CHECK_DELAY_MS - 1);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current.answers.issues).toEqual([]);
    await pass(1);
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual([
      expect.stringMatching(/lint-tac$/),
      expect.stringMatching(/decode-tac$/),
    ]);
    expect(sentBody(fetchMock, 0)).toMatchObject({ tac: BAD, product: 'METAR' });
    expect(result.current.answers.issues).toHaveLength(1);
    expect(result.current.problem).toBeNull();
  });

  it('asks nothing for an empty report', async () => {
    const fetchMock = installFormApi();
    const { result } = start('  ');
    await pass(CHECK_DELAY_MS * 2);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current.answers.segments).toEqual([]);
  });

  it('drops an answer for an older text that comes last', async () => {
    const waiting: ((response: Response) => void)[] = [];
    installFormApi({ lint: () => new Promise((resolve) => waiting.push(resolve)) });
    const { result, rerender } = start(BAD);
    await pass(CHECK_DELAY_MS);
    rerender({ tac: GOOD, product: 'METAR' });
    await pass(CHECK_DELAY_MS);
    const issue = {
      severity: 'error',
      code: 'X',
      message: 'old',
      hint: null,
      start: 19,
      end: 24,
    };
    await act(async () => waiting[1]?.(jsonResponse({ ok: true, issues: [] })));
    await act(async () => waiting[0]?.(jsonResponse({ ok: false, issues: [issue] })));
    await pass(0);
    expect(result.current.answers.issues).toEqual([]);
    expect(result.current.answers.segments).toHaveLength(3);
  });

  it('uses no answer of another report type', async () => {
    installFormApi();
    const { result, rerender } = start(GOOD);
    await pass(CHECK_DELAY_MS);
    expect(result.current.answers.segments).toHaveLength(3);
    rerender({ tac: GOOD, product: 'SPECI' });
    expect(result.current.answers.segments).toEqual([]);
  });
});

describe('AC34 no checks', () => {
  it('says offline without a connection, and asks again when it is back', async () => {
    installFormApi({ lint: new TypeError('Failed to fetch') });
    const { result } = start(BAD);
    await pass(CHECK_DELAY_MS);
    expect(result.current).toMatchObject({
      problem: 'offline',
      answers: { issues: [] },
    });
    installFormApi();
    act(() => void window.dispatchEvent(new Event('online')));
    await pass(CHECK_DELAY_MS);
    expect(result.current.problem).toBeNull();
    expect(result.current.answers.issues).toHaveLength(1);
  });

  it('says failed when the service refuses', async () => {
    installFormApi({ lint: { status: 422, body: { code: 'x', message: 'no' } } });
    const { result } = start(BAD);
    await pass(CHECK_DELAY_MS);
    expect(result.current.problem).toBe('failed');
  });
});
