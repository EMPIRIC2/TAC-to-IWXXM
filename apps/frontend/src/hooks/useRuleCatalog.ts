/**
 * Load the rules for the Rule catalogs page: the TAC and IWXXM issue
 * catalog at once, and the conversion, dissemination or decoding catalog
 * when that family is picked. [Corpus: api §Lint issue catalog §Rule catalogs]
 */

import { useCallback, useEffect, useState } from 'react';

import { fetchLintIssueCatalog, fetchRuleCatalog } from '@/utils/api';
import {
  fromIssueCatalog,
  fromRuleCatalog,
  type RuleFamily,
  type RuleRow,
} from '@/utils/rulesCatalogModel';

/** Families served by GET /rule-catalogs. */
type ExtraFamily = 'conversion' | 'dissemination' | 'decoding';
const EXTRA_FAMILIES = new Set<RuleFamily>(['conversion', 'dissemination', 'decoding']);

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
 * Rows for a family choice.
 *
 * @param family - Family filter
 * @returns Rows, load state and a retry
 * @example
 * const _ = true;
 */
export function useRuleCatalog(family: RuleFamily): RuleCatalogState {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    rows: RuleRow[];
    failed: boolean;
  } | null>(null);
  const source: ExtraFamily | 'issues' = EXTRA_FAMILIES.has(family)
    ? (family as ExtraFamily)
    : 'issues';
  const key = `${source}:${attempt}`;

  useEffect(() => {
    let live = true;
    const load = async (): Promise<RuleRow[]> => {
      if (source === 'issues') {
        const response = await fetchLintIssueCatalog({});
        return (response.issues ?? []).map((row, index) =>
          fromIssueCatalog(row as unknown as Record<string, unknown>, index),
        );
      }
      const response = await fetchRuleCatalog({ family: source });
      return (response.items ?? []).map((item, index) =>
        fromRuleCatalog(item as unknown as Record<string, unknown>, source, index),
      );
    };
    load()
      .then((rows) => {
        if (live) {
          setResult({ key, rows, failed: false });
        }
      })
      .catch(() => {
        if (live) {
          setResult({ key, rows: [], failed: true });
        }
      });
    return () => {
      live = false;
    };
  }, [source, key]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  const current = result?.key === key;
  return {
    rows: result?.rows ?? [],
    loading: !current,
    failed: current && result.failed,
    retry,
  };
}
