/**
 * Code names: the abbreviations from WMO No. 306, in four alphabetical
 * groups with product chips and search. Each row shows the meaning, the
 * products that use it, and where it is defined.
 * [Corpus: fr FR-044 FR-084] [Corpus: ui-style §Code names]
 */

import { useEffect, useMemo, useState } from 'react';

import { fetchCodeNameDictionary } from '@/utils/api';
import type { AppView } from '@/utils/appRoutes';
import {
  CODE_GROUPS,
  CODE_PRODUCTS,
  codeGroupHint,
  codeStatus,
  emptyGroupText,
  groupCodes,
  toCodeRow,
  type CodeGroupId,
  type CodeProduct,
  type CodeRow,
} from '@/utils/codeNamesModel';
import { trackUsage } from '@/utils/usageAnalytics';
import { AccordionPanel, PageHead, Tip } from './page/PageParts';
import { useSingleOpen } from '@/hooks/useSingleOpen';
import { ShellLink } from './ShellLink';
import { Button } from './ui/button';

/**
 * Props for {@link CodeNameDictionaryPage}.
 * @example
 * const _ = true;
 */
export interface CodeNameDictionaryPageProps {
  onNavigate: (view: AppView) => void;
}

/**
 * Load the whole dictionary once.
 */
function useCodeRows(): {
  rows: CodeRow[];
  loading: boolean;
  failed: boolean;
  retry: () => void;
} {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    attempt: number;
    rows: CodeRow[];
    failed: boolean;
  } | null>(null);
  useEffect(() => {
    let live = true;
    fetchCodeNameDictionary({})
      .then((response) => {
        if (live) {
          setResult({
            attempt,
            rows: (response.items ?? []).map(toCodeRow),
            failed: false,
          });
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
  const current = result?.attempt === attempt;
  return {
    rows: result?.rows ?? [],
    loading: !current,
    failed: current && result.failed,
    retry: () => setAttempt((value) => value + 1),
  };
}

/**
 * Table of one group.
 */
function CodeTable({ rows }: { rows: CodeRow[] }) {
  return (
    <table className="pg-table" data-testid="code-name-dictionary-table">
      <thead>
        <tr>
          <th scope="col" style={{ width: '16%' }}>
            Code
          </th>
          <th scope="col" style={{ width: '30%' }}>
            Meaning
          </th>
          <th scope="col" style={{ width: '36%' }}>
            Used in
          </th>
          <th scope="col" style={{ width: '18%' }}>
            Defined in
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.code} data-testid={`code-name-row-${row.code}`}>
            <th scope="row">{row.code}</th>
            <td>{row.meaning}</td>
            <td>
              {row.products.map((product) => (
                <span key={product} className="pg-pill">
                  {product}
                </span>
              ))}
            </td>
            <td className="pg-secondary">{row.definedIn}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * Code names page.
 *
 * @param props.onNavigate - Open a page without a reload
 * @example
 * const _ = true;
 */
export function CodeNameDictionaryPage({ onNavigate }: CodeNameDictionaryPageProps) {
  const { rows, loading, failed, retry } = useCodeRows();
  const [product, setProduct] = useState<CodeProduct>('All');
  const [query, setQuery] = useState('');
  const [open, toggle] = useSingleOpen<CodeGroupId>();
  const groups = useMemo(
    () => groupCodes(rows, product, query),
    [rows, product, query],
  );
  const shown = CODE_GROUPS.reduce((sum, group) => sum + groups[group.id].length, 0);
  const openRange = CODE_GROUPS.find((group) => group.id === open)?.range ?? null;

  return (
    <main
      className="pg"
      data-testid="code-name-dictionary-page"
      aria-labelledby="codes-page-title"
    >
      <PageHead
        titleId="codes-page-title"
        title="Code names"
        sub={
          <>
            {rows.length || ''} abbreviations from{' '}
            <Tip tip="The WMO Manual on Codes. It defines the code forms and abbreviations used in weather reports.">
              WMO No. 306
            </Tip>{' '}
            · Terms are in the{' '}
            <ShellLink
              view="glossary"
              onNavigate={onNavigate}
              data-testid="codes-glossary-link"
            >
              Glossary
            </ShellLink>
          </>
        }
      >
        <input
          className="pg-in pg-in--search"
          type="search"
          aria-label="Search code names"
          placeholder="Code or meaning, e.g. CB or cloud"
          maxLength={100}
          value={query}
          data-testid="code-name-dictionary-search"
          onChange={(event) => {
            if (!query && event.target.value) {
              trackUsage('code_search', '/code-names');
            }
            setQuery(event.target.value);
          }}
        />
      </PageHead>
      <div
        role="group"
        aria-label="Product"
        className="pg-seg-group"
        data-testid="code-name-dictionary-product"
      >
        {CODE_PRODUCTS.map((chip) => (
          <button
            key={chip}
            type="button"
            className="pg-seg"
            aria-pressed={chip === product}
            onClick={() => setProduct(chip)}
          >
            {chip}
          </button>
        ))}
      </div>
      <p role="status" className="pg-status" data-testid="code-name-dictionary-count">
        {loading
          ? 'Loading code names…'
          : codeStatus(rows.length, shown, product, openRange)}
      </p>
      {failed ? (
        <div
          className="pg-switch-row"
          role="alert"
          data-testid="code-name-dictionary-error"
        >
          <p className="pg-status" data-tone="error">
            The code names could not be loaded.
          </p>
          <Button type="button" variant="outline" onClick={retry}>
            Try again
          </Button>
        </div>
      ) : null}
      <div className="pg-stack">
        {CODE_GROUPS.map((group) => {
          const groupRows = groups[group.id];
          return (
            <AccordionPanel
              key={group.id}
              testId={`codes-group-${group.id}`}
              lead={
                <span className="pg-tag pg-tag--neutral pg-mono">{group.range}</span>
              }
              label={`Codes ${group.range}`}
              answer={codeGroupHint(groupRows.length, product)}
              open={open === group.id}
              onToggle={() => toggle(group.id)}
            >
              <div className="pg-table-wrap">
                {groupRows.length ? <CodeTable rows={groupRows} /> : null}
                {groupRows.length ? null : (
                  <p className="pg-empty">{emptyGroupText(product, query)}</p>
                )}
              </div>
            </AccordionPanel>
          );
        })}
      </div>
    </main>
  );
}
