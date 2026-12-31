/**
 * Marks and words of the form fields: lint-tac and decode-tac run after a
 * short pause, and an answer for an older text is never used.
 * [Corpus: fr FR-109] [Corpus: api §lint-tac §decode-tac] [Corpus: ui-style §Convert]
 */
import { useEffect, useMemo, useState } from 'react';

import type { components } from '@/generated/openapi';
import { spanMapper } from '@/utils/convertFlow';
import { movedTo, type TacChecks } from '@/utils/tacForm/status';
import { WORK_TIMEOUTS, WorkApiError, postJson } from '@/utils/workApi';

type Schemas = components['schemas'];

/** Wait after the last change before the report is checked. */
export const CHECK_DELAY_MS = 500;

/**
 * What the form gets.
 * @example
 * const checks = { answers: { tac: '', issues: [], segments: [] }, problem: null };
 */
export interface FieldChecks {
  answers: TacChecks;
  /** Why there are no marks: no connection, or a refused request. */
  problem: 'offline' | 'failed' | null;
}

interface Stored {
  product: string;
  answers: TacChecks;
  problem: FieldChecks['problem'];
}

/** Ask the service for the findings and the words of a report. */
async function askService(
  product: string,
  tac: string,
  signal: AbortSignal,
  token: string | undefined,
): Promise<TacChecks> {
  const body = { tac, product };
  const [lint, decoded] = await Promise.all([
    postJson<Schemas['LintResponse']>('/lint-tac', body, {
      signal,
      token,
      timeoutMs: WORK_TIMEOUTS.lint,
    }),
    postJson<Schemas['DecodeResponse']>('/decode-tac', body, {
      signal,
      token,
      timeoutMs: WORK_TIMEOUTS.decode,
    }),
  ]);
  const span = spanMapper(tac);
  return { tac, issues: lint.issues.map(span), segments: decoded.segments.map(span) };
}

/** No marks, and the reason. */
function withoutMarks(tac: string, error: unknown): Omit<Stored, 'product'> {
  const isHttp = error instanceof WorkApiError && error.kind === 'http';
  return {
    answers: { tac, issues: [], segments: [] },
    problem: isHttp ? 'failed' : 'offline',
  };
}

/**
 * Number that changes when the browser gets its connection back.
 * @example
 * // const reconnects = useReconnects();
 */
export function useReconnects(): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const onOnline = () => setCount((now) => now + 1);
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, []);
  return count;
}

/**
 * Check a report while it is written.
 * @param product - Report type
 * @param tac - Report text
 * @param token - Bearer JWT of a signed-in user, for the higher rate limit
 * @example
 * // const { answers, problem } = useFieldChecks('METAR', tac);
 */
export function useFieldChecks(
  product: string,
  tac: string,
  token?: string,
): FieldChecks {
  const [stored, setStored] = useState<Stored | null>(null);
  const reconnects = useReconnects();
  useEffect(() => {
    if (tac.trim() === '') {
      return undefined;
    }
    const controller = new AbortController();
    const store = (result: Omit<Stored, 'product'>) => {
      if (!controller.signal.aborted) {
        setStored({ product, ...result });
      }
    };
    const timer = setTimeout(() => {
      askService(product, tac, controller.signal, token).then(
        (answers) => store({ answers, problem: null }),
        (error: unknown) => store(withoutMarks(tac, error)),
      );
    }, CHECK_DELAY_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [product, tac, reconnects, token]);

  return useMemo(() => {
    const isUsable = stored?.product === product && tac.trim() !== '';
    return {
      answers: isUsable
        ? movedTo(stored.answers, tac)
        : { tac, issues: [], segments: [] },
      problem: isUsable ? stored.problem : null,
    };
  }, [stored, product, tac]);
}
