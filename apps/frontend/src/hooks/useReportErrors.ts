/**
 * Number of errors of each report, for the tabs. Each report is checked alone:
 * the service does not look for missing groups when it gets several at once.
 * [Corpus: fr FR-111] [Corpus: api §lint-tac] [Corpus: ui-style §Convert]
 */
import { useEffect, useState } from 'react';

import type { components } from '@/generated/openapi';
import { oneLine, type ReportSlice } from '@/utils/reportList';
import { WORK_TIMEOUTS, postJson } from '@/utils/workApi';
import { CHECK_DELAY_MS, useReconnects } from './useFieldChecks';

type LintWire = components['schemas']['LintResponse'];
type Counts = Readonly<Record<string, number>>;

const keyOf = ({ type, text }: ReportSlice) => `${type} ${oneLine(text.trim(), type)}`;

/** Errors of one report. */
async function countErrors(
  key: string,
  signal: AbortSignal,
  token: string | undefined,
): Promise<number> {
  const place = key.indexOf(' ');
  const body = { product: key.slice(0, place), tac: key.slice(place + 1) };
  const { issues } = await postJson<LintWire>('/lint-tac', body, {
    signal,
    token,
    timeoutMs: WORK_TIMEOUTS.lint,
  });
  return issues.filter((issue) => issue.severity === 'error').length;
}

/**
 * Errors of each report, or null while they are not known.
 * @param reports - Reports of the text
 * @param isOn - Whether the tabs are shown
 * @param token - Bearer JWT of a signed-in user, for the higher rate limit
 * @example
 * // useReportErrors(reports, true)[1]; // 2
 */
export function useReportErrors(
  reports: readonly ReportSlice[],
  isOn: boolean,
  token?: string,
): readonly (number | null)[] {
  const [counts, setCounts] = useState<Counts>({});
  const reconnects = useReconnects();
  const keys = reports.map(keyOf);
  const open = isOn ? [...new Set(keys)].filter((key) => !(key in counts)) : [];
  const wanted = JSON.stringify(open);
  useEffect(() => {
    const todo = JSON.parse(wanted) as string[];
    if (todo.length === 0) {
      return undefined;
    }
    const controller = new AbortController();
    const check = async () => {
      const found: Record<string, number> = {};
      try {
        for (const key of todo) {
          found[key] = await countErrors(key, controller.signal, token);
        }
      } catch {
        // Without an answer the tab shows the time; the form says why.
      }
      if (!controller.signal.aborted && Object.keys(found).length > 0) {
        setCounts((now) => ({ ...now, ...found }));
      }
    };
    const timer = setTimeout(() => void check(), CHECK_DELAY_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [wanted, reconnects, token]);
  return keys.map((key) => counts[key] ?? null);
}
