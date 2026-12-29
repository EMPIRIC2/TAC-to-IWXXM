/**
 * Load the TAC and IWXXM rules for the Rule catalogs page.
 * [Corpus: api §Lint issue catalog]
 */

import { useCallback, useEffect, useState } from 'react';

import { fetchLintIssueCatalog } from '@/utils/api';
import { fromIssueCatalog, type RuleRow } from '@/utils/rulesCatalogModel';

/**
 * Catalog load state.
 * @example
 * const _ = true;
 */
export interface RuleCatalogState {
  rows: RuleRow[];
  loading: boolean;
  failed: boolean;
  retry: () => void;
}

/**
 * The rules.
 *
 * @returns Rows, load state and a retry
 * @example
 * const _ = true;
 */
export function useRuleCatalog(): RuleCatalogState {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    attempt: number;
    rows: RuleRow[];
    failed: boolean;
  } | null>(null);

  useEffect(() => {
    let live = true;
    fetchLintIssueCatalog()
      .then((response) => {
        const rows = (response.issues ?? []).map(fromIssueCatalog);
        if (live) {
          setResult({ attempt, rows, failed: false });
        }
      })
      .catch(() => {
        if (live) {
          setResult({ attempt, rows: [], failed: true });
        }
      });
    return () => {
      live = false;
    };
  }, [attempt]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  const current = result?.attempt === attempt;
  return {
    rows: result?.rows ?? [],
    loading: !current,
    failed: current && result.failed,
    retry,
  };
}
