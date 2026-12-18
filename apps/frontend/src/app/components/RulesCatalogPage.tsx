/**
 * Rule catalogs: search, filters (product, family, access, sort), and the
 * rules grouped as Errors, Warnings and Info, one group open at a time.
 * A rule opens to its examples, standard and hit count. A code opened from
 * Convert opens its group and row.
 * [Corpus: fr FR-044] [Corpus: ui-style §Rule catalogs]
 */

import { Filter } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useRuleCatalog } from '@/hooks/useRuleCatalog';
import type { AppView } from '@/utils/appRoutes';
import { loadRuleHits } from '@/utils/ruleHits';
import {
  RULE_ACCESS,
  RULE_FAMILIES,
  RULE_LEVELS,
  RULE_LEVEL_TEXT,
  RULE_PRODUCTS,
  RULE_SORTS,
  defaultRuleFilters,
  groupHint,
  groupRules,
  type RuleFamily,
  type RuleFilters,
  type RuleLevel,
} from '@/utils/rulesCatalogModel';
import { trackUsage } from '@/utils/usageAnalytics';
import { AccordionPanel, PageHead, Tip } from './page/PageParts';
import { useSingleOpen } from '@/hooks/useSingleOpen';
import { RuleRowItem } from './RuleRowItem';
import { Button } from './ui/button';

/**
 * Props for {@link RulesCatalogPage}.
 * @example
 * const _ = true;
 */
export interface RulesCatalogPageProps {
  onNavigate: (view: AppView) => void;
  /** Code to open, from a Convert note. */
  focusCode?: string;
  /** Family to filter to, from a Convert note. */
  initialFamily?: 'lint' | 'iwxxm';
  /** Called once the focus code was handled. */
  onFocusHandled?: () => void;
  /** Bearer token when signed in (hit counts from synced history). */
  accessToken?: string;
}

/**
 * Native select for one filter. A label with a tooltip in it is drawn as a
 * caption, and the select is named by `name` so the tooltip stays separate.
 */
function FilterSelect(props: {
  id: string;
  label: ReactNode;
  name?: string;
  value: string;
  options: readonly { id: string; label: string }[];
  onChange: (value: string) => void;
  testId?: string;
}) {
  return (
    <div>
      {props.name ? (
        <span className="pg-lbl">{props.label}</span>
      ) : (
        <label className="pg-lbl" htmlFor={props.id}>
          {props.label}
        </label>
      )}
      <select
        id={props.id}
        className="pg-in"
        aria-label={props.name}
        value={props.value}
        data-testid={props.testId}
        onChange={(event) => props.onChange(event.target.value)}
      >
        {props.options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Line in a group with no rules after filtering. */
const EMPTY_TEXT: Record<RuleLevel, string> = {
  error: 'No errors match these filters.',
  warning: 'No warnings match these filters.',
  info: 'No info notes match these filters.',
};

/** Plain choices as select options. */
const asOptions = (values: readonly string[]) =>
  values.map((value) => ({ id: value, label: value }));

/**
 * Filters panel.
 */
function FiltersPanel({
  filters,
  onChange,
}: {
  filters: RuleFilters;
  onChange: (next: RuleFilters) => void;
}) {
  return (
    <div className="pg-panel pg-filters pg-reveal" data-testid="rules-filters">
      <FilterSelect
        id="rules-product"
        label="Product"
        value={filters.product}
        options={asOptions(RULE_PRODUCTS)}
        onChange={(value) =>
          onChange({ ...filters, product: value as RuleFilters['product'] })
        }
      />
      <FilterSelect
        id="rules-family"
        testId="lint-validation-catalog-family-filter"
        label="Family"
        value={filters.family}
        options={RULE_FAMILIES}
        onChange={(value) => onChange({ ...filters, family: value as RuleFamily })}
      />
      <FilterSelect
        id="rules-access"
        name="Access"
        label={
          <Tip tip="Open: the source document is free to read. Paywall: the source must be bought from its publisher.">
            Access
          </Tip>
        }
        value={filters.access}
        options={asOptions(RULE_ACCESS)}
        onChange={(value) =>
          onChange({ ...filters, access: value as RuleFilters['access'] })
        }
      />
      <FilterSelect
        id="rules-sort"
        label="Sort"
        value={filters.sort}
        options={asOptions(RULE_SORTS)}
        onChange={(value) =>
          onChange({ ...filters, sort: value as RuleFilters['sort'] })
        }
      />
    </div>
  );
}

/**
 * Open the group and row of a code from Convert, once the rules are in.
 */
function useFocusCode(
  props: RulesCatalogPageProps,
  rows: { code: string; level: RuleLevel }[],
  openGroup: (level: RuleLevel) => void,
  openRow: (code: string) => void,
): string | null {
  const handled = useRef<string | null>(null);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const { focusCode, onFocusHandled } = props;
  /* eslint-disable react-hooks/set-state-in-effect -- open and highlight the rule a Convert note asked for, once the rules arrive */
  useEffect(() => {
    if (!focusCode || rows.length === 0 || handled.current === focusCode) {
      return;
    }
    handled.current = focusCode;
    const row = rows.find((candidate) => candidate.code === focusCode);
    if (row) {
      openGroup(row.level);
      openRow(row.code);
      setHighlighted(row.code);
      requestAnimationFrame(() =>
        document
          .querySelector(`[data-testid="lint-validation-catalog-entry-${row.code}"]`)
          ?.scrollIntoView({ block: 'nearest' }),
      );
    }
    onFocusHandled?.();
  }, [focusCode, rows, openGroup, openRow, onFocusHandled]);
  /* eslint-enable react-hooks/set-state-in-effect */
  return highlighted;
}

/**
 * Rule catalogs page.
 *
 * @param props - See {@link RulesCatalogPageProps}
 * @example
 * const _ = true;
 */
export function RulesCatalogPage(props: RulesCatalogPageProps) {
  const [filters, setFilters] = useState<RuleFilters>(() => ({
    ...defaultRuleFilters(),
    family: props.initialFamily ?? 'all',
  }));
  const [showFilters, setShowFilters] = useState(Boolean(props.initialFamily));
  const [openGroup, toggleGroup, setOpenGroup] = useSingleOpen<RuleLevel>();
  const [openRow, toggleRow, setOpenRow] = useSingleOpen<string>();
  const [hits, setHits] = useState<Record<string, number>>({});
  const catalog = useRuleCatalog(filters.family);
  const groups = useMemo(
    () => groupRules(catalog.rows, filters),
    [catalog.rows, filters],
  );

  useEffect(() => {
    let live = true;
    void loadRuleHits(props.accessToken).then((loaded) => {
      if (live) {
        setHits(loaded);
      }
    });
    return () => {
      live = false;
    };
  }, [props.accessToken]);

  const highlighted = useFocusCode(props, catalog.rows, setOpenGroup, setOpenRow);

  const onSearch = (query: string) => {
    if (!filters.query && query) {
      trackUsage('catalog_search', '/rule-catalogs');
    }
    setFilters({ ...filters, query });
  };

  return (
    <main
      className="pg"
      data-testid="lint-validation-catalog-page"
      aria-labelledby="rules-page-title"
    >
      <PageHead titleId="rules-page-title" title="Rule catalogs">
        <div
          style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}
        >
          <input
            className="pg-in pg-in--search"
            type="search"
            aria-label="Search rules"
            placeholder="Code or words, e.g. cloud height"
            maxLength={200}
            value={filters.query}
            data-testid="lint-validation-catalog-search"
            onChange={(event) => onSearch(event.target.value)}
          />
          <Button
            type="button"
            variant="outline"
            aria-expanded={showFilters}
            data-testid="rules-filters-toggle"
            onClick={() => setShowFilters(!showFilters)}
          >
            <Filter size={14} aria-hidden="true" />
            Filters
          </Button>
        </div>
      </PageHead>
      {showFilters ? <FiltersPanel filters={filters} onChange={setFilters} /> : null}
      {catalog.failed ? (
        <div className="pg-switch-row" role="alert">
          <p className="pg-status" data-tone="error">
            The rules could not be loaded.
          </p>
          <Button type="button" variant="outline" onClick={catalog.retry}>
            Try again
          </Button>
        </div>
      ) : null}
      {catalog.loading ? (
        <p className="pg-status" role="status">
          Loading rules…
        </p>
      ) : null}
      <p className="sr-only" role="status" data-testid="rules-count">
        {catalog.loading
          ? ''
          : `${groups.error.length + groups.warning.length + groups.info.length} rules match.`}
      </p>
      <div className="pg-stack" data-testid="lint-validation-catalog-list">
        {/* Before the first reply there is nothing to count: show no groups. */}
        {(catalog.loading && catalog.rows.length === 0 ? [] : RULE_LEVELS).map(
          (level) => {
            const rows = groups[level];
            return (
              <AccordionPanel
                key={level}
                testId={`rules-group-${level}`}
                edgeStyle={`pg-edge--${level}`}
                lead={
                  <span
                    className={`pg-tag ${rows.length ? `pg-tag--${level}` : 'pg-tag--empty'}`}
                  >
                    {rows.length}
                  </span>
                }
                label={RULE_LEVEL_TEXT[level].label}
                answer={groupHint(level, rows.length)}
                open={openGroup === level}
                onToggle={() => toggleGroup(level)}
              >
                {rows.map((row) => (
                  <RuleRowItem
                    key={row.code}
                    row={row}
                    open={openRow === row.code}
                    onToggle={() => toggleRow(row.code)}
                    hits={hits[row.code] ?? 0}
                    highlighted={highlighted === row.code}
                    onNavigate={props.onNavigate}
                  />
                ))}
                {rows.length === 0 ? (
                  <p className="pg-empty">{EMPTY_TEXT[level]}</p>
                ) : null}
              </AccordionPanel>
            );
          },
        )}
        <p className="pg-m0" style={{ marginTop: 4 }}>
          Missing a rule?{' '}
          <a
            href="https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/new"
            target="_blank"
            rel="noopener noreferrer"
          >
            Open an issue on GitHub
          </a>
        </p>
      </div>
    </main>
  );
}
