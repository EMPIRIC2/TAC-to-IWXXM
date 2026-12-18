/**
 * Heading builder and heading check calls for step 2. The builder runs when
 * the chosen reports or the station defaults change; the check runs a short
 * time after the operator stops typing.
 * [Corpus: api] [Corpus: fr FR-090..FR-097]
 */

import { useEffect, useState } from 'react';

import { isAbortError } from '@/utils/betaApi';
import {
  buildHeading,
  checkHeading,
  type DissemReport,
  type HeadingField,
  type HeadingResult,
  type HeadingValues,
} from '@/utils/disseminationApi';
import { describeError, type ErrorView } from '@/utils/disseminationForms';

/** Wait after the last change before the check runs. */
export const HEADING_CHECK_DELAY_MS = 300;

/**
 * State of the heading builder.
 * @example
 * const _ = true;
 */
export interface HeadingState {
  /** Builder answer, or null. */
  heading: HeadingResult | null;
  /** Whether the builder is running. */
  loading: boolean;
  /** Builder error, or null. */
  error: ErrorView | null;
}

/**
 * Builder answer with the request it answers.
 * @example
 * const _ = true;
 */
interface Answer {
  /** Request key. */
  key: string;
  /** Builder answer. */
  heading?: HeadingResult;
  /** Builder error. */
  error?: ErrorView;
}

/**
 * Build the heading for the chosen reports.
 *
 * @param token - Bearer token
 * @param reports - Chosen reports
 * @param version - Changes when station defaults change
 * @returns Heading state
 * @example
 * const _ = true;
 */
export function useDissemHeading(
  token: string,
  reports: readonly DissemReport[],
  version: number,
): HeadingState {
  const key = JSON.stringify({ reports, version });
  const [answer, setAnswer] = useState<Answer | null>(null);
  const empty = reports.length === 0;
  useEffect(() => {
    if (empty) {
      return undefined;
    }
    const controller = new AbortController();
    const body = (JSON.parse(key) as { reports: DissemReport[] }).reports;
    buildHeading(token, body, controller.signal)
      .then((heading) => setAnswer({ key, heading }))
      .catch((error: unknown) => {
        if (!isAbortError(error)) {
          setAnswer({ key, error: describeError(error) });
        }
      });
    return () => controller.abort();
  }, [token, key, empty]);
  const current = answer?.key === key ? answer : null;
  return {
    heading: current?.heading ?? null,
    loading: !empty && current === null,
    error: current?.error ?? null,
  };
}

/**
 * Check the heading values a short time after they change.
 *
 * @param token - Bearer token
 * @param values - Heading values
 * @param enabled - Run only when a heading is built
 * @returns Latest field errors, or null before the first check
 * @example
 * const _ = true;
 */
export function useHeadingCheck(
  token: string,
  values: HeadingValues,
  enabled: boolean,
): Partial<Record<HeadingField, string>> | null {
  const key = JSON.stringify(values);
  const [errors, setErrors] = useState<Partial<Record<HeadingField, string>> | null>(
    null,
  );
  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      checkHeading(token, JSON.parse(key) as HeadingValues, controller.signal)
        .then((result) => setErrors(result.errors))
        .catch(() => undefined);
    }, HEADING_CHECK_DELAY_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [token, key, enabled]);
  return errors;
}
