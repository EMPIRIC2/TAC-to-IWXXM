/**
 * One rule in Rule catalogs: a row that opens to the description, a
 * passing and a failing example, what a hit means, where it is checked,
 * the standard with its access, and how many of the operator's reports hit it.
 * [Corpus: ui-style §Rule catalogs] [Corpus: fr FR-044]
 */

import type { AppView } from '@/utils/appRoutes';
import {
  RULE_FAMILIES,
  RULE_LEVEL_TEXT,
  NO_EXAMPLE,
  hitsText,
  type RuleRow,
} from '@/utils/rulesCatalogModel';
import { Chevron, Tip } from './page/PageParts';
import { ShellLink } from './ShellLink';

/**
 * Passing or failing example box.
 */
function Example({
  kind,
  tac,
  why,
}: {
  kind: 'pass' | 'fail';
  tac: string | null;
  why: string | null;
}) {
  return (
    <div
      className={`pg-example pg-example--${kind}`}
      data-testid={`rule-example-${kind}`}
    >
      <div className="pg-example-head">
        <span aria-hidden="true">{kind === 'pass' ? '✓ ' : '✕ '}</span>
        {kind === 'pass' ? 'Passes' : 'Fails'}
      </div>
      <p className={`pg-example-tac ${tac ? 'pg-mono' : 'pg-muted'}`}>
        {tac ?? NO_EXAMPLE}
      </p>
      {why ? <p className="pg-example-why">{why}</p> : null}
    </div>
  );
}

/**
 * Standard name, link and access note.
 */
function Standard({ row }: { row: RuleRow }) {
  if (!row.sourceName) {
    return <>Not recorded</>;
  }
  const name = row.sourceUrl ? (
    <a href={row.sourceUrl} target="_blank" rel="noopener noreferrer">
      {row.sourceName}
    </a>
  ) : (
    row.sourceName
  );
  if (row.access === 'Paywall') {
    return (
      <>
        {name}{' '}
        <Tip
          tip={`${row.sourceName} is sold by its publisher. The rule summary on this page is free to read.`}
        >
          <span className="pg-muted">(paid)</span>
        </Tip>
      </>
    );
  }
  return (
    <>
      {name}
      {row.access === 'Open' ? <span className="pg-muted"> (free to read)</span> : null}
    </>
  );
}

/**
 * Props for {@link RuleRowItem}.
 * @example
 * const _ = true;
 */
export interface RuleRowItemProps {
  row: RuleRow;
  open: boolean;
  onToggle: () => void;
  hits: number;
  highlighted: boolean;
  onNavigate: (view: AppView) => void;
}

/**
 * One rule row and, when open, its detail.
 *
 * @param props - See {@link RuleRowItemProps}
 * @example
 * const _ = true;
 */
export function RuleRowItem({
  row,
  open,
  onToggle,
  hits,
  highlighted,
  onNavigate,
}: RuleRowItemProps) {
  const detailId = `rule-detail-${row.code}`;
  return (
    <div
      data-testid={`lint-validation-catalog-entry-${row.code}`}
      data-highlighted={highlighted ? 'true' : undefined}
    >
      <button
        type="button"
        className="pg-rrow"
        aria-expanded={open}
        aria-controls={detailId}
        onClick={onToggle}
      >
        <span className="pg-acc-text">
          <span className="pg-code">{row.code}</span>
          {row.title}
        </span>
        <Chevron />
      </button>
      {open ? (
        <div
          id={detailId}
          className="pg-rdet pg-reveal"
          data-testid="lint-validation-catalog-detail"
        >
          <p className="pg-m0" style={{ lineHeight: 1.55 }}>
            {row.description}
          </p>
          <div className="pg-examples">
            <Example kind="pass" tac={row.pass} why={row.passWhy} />
            <Example kind="fail" tac={row.fail} why={row.failWhy} />
          </div>
          <dl className="pg-meta">
            <div>
              <dt>If a report hits it</dt>
              <dd>{RULE_LEVEL_TEXT[row.level].effect}</dd>
            </div>
            <div>
              <dt>Checked during</dt>
              <dd>{RULE_FAMILIES.find((family) => family.id === row.family)?.label}</dd>
            </div>
            <div>
              <dt>Standard</dt>
              <dd>
                <Standard row={row} />
              </dd>
            </div>
            <div>
              <dt>Your reports</dt>
              <dd data-testid="rule-hits">
                {hitsText(hits)}
                {hits > 0 ? (
                  <>
                    {' · '}
                    <ShellLink view="history" onNavigate={onNavigate}>
                      Show in History
                    </ShellLink>
                  </>
                ) : null}
              </dd>
            </div>
          </dl>
        </div>
      ) : null}
    </div>
  );
}
