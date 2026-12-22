/**
 * Parts of the Privacy page: a consent category with its switch and its
 * "What is collected" list.
 * [Corpus: fr FR-100] [Corpus: ui-style §Privacy]
 */

import { PRIVACY_COPY, type CollectedRow } from '@/utils/privacyPageCopy';
import { Switch } from './ui/switch';

/**
 * "What is collected" disclosure.
 *
 * @param props.rows - Term and detail rows
 * @example
 * const _ = true;
 */
export function CollectedDetails({
  rows,
  testId,
}: {
  rows: CollectedRow[];
  testId?: string;
}) {
  return (
    <details className="pg-details" data-testid={testId}>
      <summary>{PRIVACY_COPY.whatCollected}</summary>
      <dl className="pg-dl2">
        {rows.map((row) => (
          <div key={row.term} style={{ display: 'contents' }}>
            <dt>{row.term}</dt>
            <dd>{row.detail}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

/**
 * Props for {@link ConsentCategory}.
 * @example
 * const _ = true;
 */
export interface ConsentCategoryProps {
  /** Category name; also the switch's accessible name. */
  title: string;
  /** One line about it. */
  body: string;
  /** What is collected. */
  rows: CollectedRow[];
  /** Switch state. */
  on: boolean;
  /** Turn on or off. */
  onChange: (on: boolean) => void;
  /** Test id prefix. */
  testId: string;
}

/**
 * One consent category: name, line, On/Off word, switch, and details.
 *
 * @param props - See {@link ConsentCategoryProps}
 * @example
 * const _ = true;
 */
export function ConsentCategory(props: ConsentCategoryProps) {
  return (
    <section
      className={`pg-panel pg-edge ${props.on ? 'pg-edge--success' : ''}`}
      data-testid={props.testId}
    >
      <div className="pg-cat">
        <div style={{ flex: '1 1 calc(320 * var(--px))', minWidth: 0 }}>
          <h2 className="pg-h2-cat">{props.title}</h2>
          <p className="pg-secondary" style={{ margin: 'calc(2 * var(--px)) 0 0' }}>
            {props.body}
          </p>
        </div>
        <span className="pg-on" data-on={props.on ? 'true' : 'false'}>
          {props.on ? PRIVACY_COPY.on : PRIVACY_COPY.off}
        </span>
        <Switch
          checked={props.on}
          aria-label={props.title}
          data-testid={`${props.testId}-switch`}
          onCheckedChange={props.onChange}
        />
      </div>
      <CollectedDetails rows={props.rows} />
    </section>
  );
}
