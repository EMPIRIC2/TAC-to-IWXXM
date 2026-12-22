/**
 * Rule catalogs page model: one row shape for every catalog, filters,
 * sort, groups by level, and the per-report hit sentence.
 * [Corpus: fr FR-044] [Corpus: api §Lint issue catalog §Rule hits]
 * [Corpus: ui-style §Rule catalogs]
 */

/** Levels, in group order. */
export const RULE_LEVELS = ['error', 'warning', 'info'] as const;

/**
 * Rule level.
 * @example
 * const _ = true;
 */
export type RuleLevel = (typeof RULE_LEVELS)[number];

/** Family filter choices. `all` is TAC and IWXXM validation. */
export const RULE_FAMILIES = [
  { id: 'all', label: 'All' },
  { id: 'lint', label: 'TAC validation' },
  { id: 'iwxxm', label: 'IWXXM validation' },
  { id: 'conversion', label: 'Conversion' },
  { id: 'dissemination', label: 'Dissemination' },
  { id: 'decoding', label: 'Decoding' },
] as const;

/**
 * Family filter id.
 * @example
 * const _ = true;
 */
export type RuleFamily = (typeof RULE_FAMILIES)[number]['id'];

/** Product filter choices. */
export const RULE_PRODUCTS = [
  'All',
  'METAR',
  'SPECI',
  'TAF',
  'SIGMET',
  'AIRMET',
  'VAA',
  'TCA',
  'SWXA',
  'VONA',
] as const;

/** Access filter choices. */
export const RULE_ACCESS = ['All', 'Open', 'Paywall'] as const;

/** Sort choices. */
export const RULE_SORTS = ['Code', 'Level'] as const;

/** Shown where the catalog has no verified example yet. */
export const NO_EXAMPLE = 'No checked example yet.';

/** Group heads: label, hint, and what a hit means. */
export const RULE_LEVEL_TEXT: Record<
  RuleLevel,
  { label: string; hint: string; effect: string }
> = {
  error: {
    label: 'Errors',
    hint: 'Each one blocks conversion.',
    effect: 'Conversion stops. Fix the report and convert again.',
  },
  warning: {
    label: 'Warnings',
    hint: 'The report converts, but check it.',
    effect: 'The report still converts. Check it before sending.',
  },
  info: {
    label: 'Info',
    hint: 'For information only.',
    effect: 'Nothing to fix. The note records what was recognised.',
  },
};

/**
 * One rule as the page shows it.
 * @example
 * const _ = true;
 */
export interface RuleRow {
  code: string;
  level: RuleLevel;
  title: string;
  description: string;
  family: Exclude<RuleFamily, 'all'>;
  product: string | null;
  access: 'Open' | 'Paywall' | null;
  sourceName: string | null;
  sourceUrl: string | null;
  pass: string | null;
  passWhy: string | null;
  fail: string | null;
  failWhy: string | null;
  /** Catalog order, for the Level sort. */
  order: number;
}

/**
 * Text field or null.
 */
function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/**
 * Level from a catalog severity; unknown is info.
 *
 * @param severity - Severity text
 * @returns Level
 * @example
 * const _ = true;
 */
export function levelOf(severity: unknown): RuleLevel {
  const key = typeof severity === 'string' ? severity.toLowerCase() : '';
  return (RULE_LEVELS as readonly string[]).includes(key) ? (key as RuleLevel) : 'info';
}

/**
 * Access from the catalog's source access; paid sources are Paywall.
 *
 * @param access - `public`, `paywall`, `login`, `captcha` or `semantic_only`
 * @returns Open, Paywall, or null when unknown
 * @example
 * const _ = true;
 */
export function accessOf(access: unknown): RuleRow['access'] {
  const key = text(access)?.toLowerCase();
  if (!key) {
    return null;
  }
  return key === 'paywall' ? 'Paywall' : 'Open';
}

/**
 * Message template as plain words: placeholders and empty brackets go.
 *
 * @param template - Catalog message
 * @returns Sentence
 * @example
 * const _ = true;
 */
export function plainMessage(template: string): string {
  const words = template
    .replace(/\{[^}]*\}/g, '')
    .replace(/\(\s*\)/g, '')
    .replace(/:\s*\./g, '.')
    .replace(/\s+([.,;:])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * Short title: the first sentence of the message.
 *
 * @param message - Plain message
 * @returns First sentence, without the full stop
 * @example
 * const _ = true;
 */
export function firstSentence(message: string): string {
  const match = /^(.+?[a-z0-9)'"])\.(\s|$)/i.exec(message);
  return (match?.[1] ?? message).replace(/\.$/, '');
}

/**
 * Map a row of GET /lint-issue-catalog. Examples come only from the API,
 * where each pair is checked against the linter.
 *
 * @param raw - Catalog row
 * @param order - Position in the catalog
 * @returns Page row
 * @example
 * const _ = true;
 */
export function fromIssueCatalog(raw: Record<string, unknown>, order: number): RuleRow {
  const message = plainMessage(text(raw.message_template) ?? String(raw.code));
  const pass = text(raw.example_pass);
  const fail = text(raw.example_fail);
  return {
    code: String(raw.code),
    level: levelOf(raw.severity),
    title: firstSentence(message),
    description: message,
    family: raw.family === 'iwxxm' ? 'iwxxm' : 'lint',
    product: text(raw.product),
    access: accessOf(raw.source_access),
    sourceName: text(raw.source_name) ?? text(raw.source_id),
    sourceUrl: text(raw.source_url),
    pass,
    passWhy: pass ? text(raw.example_pass_why) : null,
    fail,
    failWhy: fail ? text(raw.example_fail_why) : null,
    order,
  };
}

/**
 * Map a row of GET /rule-catalogs (conversion, dissemination, decoding).
 *
 * @param raw - Catalog item
 * @param family - Catalog family
 * @param order - Position in the catalog
 * @returns Page row
 * @example
 * const _ = true;
 */
export function fromRuleCatalog(
  raw: Record<string, unknown>,
  family: 'conversion' | 'dissemination' | 'decoding',
  order: number,
): RuleRow {
  const summary = text(raw.summary);
  const title = text(raw.title) ?? String(raw.id);
  return {
    code: String(raw.id),
    level: levelOf(raw.severity),
    title: summary ? firstSentence(summary) : title,
    description: [summary ?? title, text(raw.conform_note)].filter(Boolean).join(' '),
    family,
    product: null,
    access: accessOf(raw.source_access),
    sourceName: text(raw.source_attribution)?.split(' - ')[0] ?? null,
    sourceUrl: text(raw.source_url),
    pass: null,
    passWhy: null,
    fail: null,
    failWhy: null,
    order,
  };
}

/**
 * Filters on the page.
 * @example
 * const _ = true;
 */
export interface RuleFilters {
  query: string;
  product: (typeof RULE_PRODUCTS)[number];
  family: RuleFamily;
  access: (typeof RULE_ACCESS)[number];
  sort: (typeof RULE_SORTS)[number];
}

/**
 * Default filters.
 * @example
 * const _ = true;
 */
export function defaultRuleFilters(): RuleFilters {
  return { query: '', product: 'All', family: 'all', access: 'All', sort: 'Code' };
}

/**
 * Whether one row passes the filters. A rule with no product applies to all.
 *
 * @param row - Rule
 * @param filters - Filters
 * @returns True to show it
 * @example
 * const _ = true;
 */
export function ruleMatches(row: RuleRow, filters: RuleFilters): boolean {
  if (
    filters.product !== 'All' &&
    row.product !== null &&
    row.product !== filters.product
  ) {
    return false;
  }
  if (filters.family !== 'all' && row.family !== filters.family) {
    return false;
  }
  if (filters.access !== 'All' && row.access !== filters.access) {
    return false;
  }
  const query = filters.query.trim().toLowerCase();
  if (!query) {
    return true;
  }
  return [row.code, row.title, row.description].some((field) =>
    field.toLowerCase().includes(query),
  );
}

/**
 * Rows grouped by level, filtered and sorted.
 *
 * @param rows - All rows
 * @param filters - Filters
 * @returns One list per level, in group order
 * @example
 * const _ = true;
 */
export function groupRules(
  rows: RuleRow[],
  filters: RuleFilters,
): Record<RuleLevel, RuleRow[]> {
  const compare =
    filters.sort === 'Code'
      ? (a: RuleRow, b: RuleRow) => a.code.localeCompare(b.code)
      : (a: RuleRow, b: RuleRow) => a.order - b.order;
  const shown = rows.filter((row) => ruleMatches(row, filters)).sort(compare);
  return {
    error: shown.filter((row) => row.level === 'error'),
    warning: shown.filter((row) => row.level === 'warning'),
    info: shown.filter((row) => row.level === 'info'),
  };
}

/**
 * Group head hint, such as "3 rules. Each one blocks conversion."
 *
 * @param level - Group level
 * @param count - Rows shown
 * @returns Hint
 * @example
 * const _ = true;
 */
export function groupHint(level: RuleLevel, count: number): string {
  if (count === 0) {
    return 'None match these filters.';
  }
  return `${count} ${count === 1 ? 'rule' : 'rules'}. ${RULE_LEVEL_TEXT[level].hint}`;
}

/**
 * Hit sentence for "Your reports".
 *
 * @param hits - Reports that hit the rule
 * @returns Sentence
 * @example
 * const _ = true;
 */
export function hitsText(hits: number): string {
  if (hits === 0) {
    return 'None have hit this rule';
  }
  return hits === 1 ? '1 report hit this rule' : `${hits} reports hit this rule`;
}
