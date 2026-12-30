/**
 * TC-UFB-084 — number of errors of each report, also after a lost connection.
 * [Corpus: tests TC-UFB-084] [Corpus: fr FR-111]
 */
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { BAD_CLOUD, installBatchApi, TTPP } from '@/test/batchApiFake';
import { listReports } from '@/utils/reportList';
import { useReportErrors } from './useReportErrors';

afterEach(() => {
  vi.unstubAllGlobals();
});

it('AC21 AC34 counts again when the connection is back', async () => {
  const reports = listReports(`${TTPP}\n${BAD_CLOUD}`, 'METAR');
  const lost = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
  vi.stubGlobal('fetch', lost);
  const { result } = renderHook(() => useReportErrors(reports, true));
  await waitFor(() => expect(lost).toHaveBeenCalled());
  expect(result.current).toEqual([null, null]);
  installBatchApi();
  window.dispatchEvent(new Event('online'));
  await waitFor(() => expect(result.current).toEqual([0, 1]));
});
