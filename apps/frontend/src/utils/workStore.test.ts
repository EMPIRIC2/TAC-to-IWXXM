/**
 * Tab report store: session storage, active report, remove, broken or full storage.
 * [Corpus: fr FR-085 FR-087] [Corpus: tests TC-UIR-214]
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { sampleReport } from '@/test/workSamples';
import {
  MAX_SESSION_REPORTS,
  WORK_STORE_KEY,
  activeReport,
  getWorkState,
  patchReport,
  putReport,
  putResult,
  readStored,
  removeReport,
  resetWorkStore,
  setWorkState,
  subscribeWork,
} from './workStore';

beforeEach(() => {
  resetWorkStore();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('work store', () => {
  it('reads an empty, broken or partial stored value', () => {
    sessionStorage.removeItem(WORK_STORE_KEY);
    expect(readStored().reports).toEqual([]);
    sessionStorage.setItem(WORK_STORE_KEY, '{oops');
    expect(readStored().draft).toBe('');
    sessionStorage.setItem(
      WORK_STORE_KEY,
      JSON.stringify({ reports: 'x', activeId: 3, draft: 4, draftSessionId: 5 }),
    );
    expect(readStored()).toMatchObject({
      reports: [],
      activeId: null,
      draft: '',
      draftSessionId: null,
    });
    sessionStorage.setItem(
      WORK_STORE_KEY,
      JSON.stringify({
        reports: [sampleReport('a')],
        activeId: 'a',
        draft: 'METAR',
        draftSessionId: 's',
        options: { outputName: 'x' },
        entryMode: 'guided',
        reportIndex: 2,
        runIds: ['a', null],
      }),
    );
    const stored = readStored();
    expect(stored.activeId).toBe('a');
    expect(stored.options.outputName).toBe('x');
    expect(stored).toMatchObject({
      entryMode: 'guided',
      reportIndex: 2,
      runIds: ['a', null],
    });
    expect(stored.draftSessionId).toBe('s');
  });

  it('puts, patches, removes and tells subscribers', () => {
    const listener = vi.fn();
    const off = subscribeWork(listener);
    putReport(sampleReport('a'));
    putReport(sampleReport('b'));
    expect(getWorkState().reports.map((r) => r.id)).toEqual(['b', 'a']);
    expect(activeReport(getWorkState())?.id).toBe('b');
    putReport(sampleReport('a', { outputName: 'NEW' }));
    expect(getWorkState().reports.map((r) => r.id)).toEqual(['a', 'b']);
    patchReport('b', { sessionId: 's1' });
    expect(getWorkState().reports.find((r) => r.id === 'b')?.sessionId).toBe('s1');
    removeReport('b');
    expect(getWorkState().activeId).toBe('a');
    removeReport('a');
    expect(getWorkState().activeId).toBeNull();
    putReport(sampleReport('c'));
    putReport(sampleReport('d'));
    setWorkState({ activeId: 'd' });
    removeReport('c');
    expect(getWorkState().activeId).toBe('d');
    expect(listener).toHaveBeenCalled();
    off();
    listener.mockClear();
    setWorkState({ draft: 'x' });
    expect(listener).not.toHaveBeenCalled();
    expect(JSON.parse(sessionStorage.getItem(WORK_STORE_KEY) as string).draft).toBe(
      'x',
    );
  });

  it('remembers the result of each report by its place', () => {
    putResult(sampleReport('b'), 1);
    expect(getWorkState()).toMatchObject({ runIds: [null, 'b'], activeId: 'b' });
    putResult(sampleReport('a'), 0);
    expect(getWorkState().runIds).toEqual(['a', 'b']);
  });

  it('keeps at most 200 reports and has no active report when empty', () => {
    for (let i = 0; i < MAX_SESSION_REPORTS + 3; i += 1) {
      putReport(sampleReport(`r${i}`));
    }
    expect(getWorkState().reports).toHaveLength(MAX_SESSION_REPORTS);
    resetWorkStore();
    expect(activeReport(getWorkState())).toBeNull();
  });

  it('keeps working from memory when storage is full', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    setWorkState({ draft: 'kept' });
    expect(getWorkState().draft).toBe('kept');
  });
});
