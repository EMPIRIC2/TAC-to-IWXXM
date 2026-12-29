/**
 * Panel of the chosen group: its words, its parts, and the IWXXM of each part.
 * [Corpus: ui-style §Breakdown] [Corpus: fr FR-108]
 */
import type { CSSProperties } from 'react';

import type { BreakdownGroup, BreakdownPart } from '@/utils/breakdown/types';
import { BREAKDOWN_COPY, groupCount } from '@/utils/breakdownCopy';
import { WorkIcon } from '../workpages/WorkIcons';

/**
 * Props for {@link BreakdownPanel}.
 * @example
 * // <BreakdownPanel {...props} />
 */
export interface BreakdownPanelProps {
  xml: string;
  group: BreakdownGroup;
  /** Place of the group among the TAC groups and the rest of the file. */
  index: number;
  /** Number of TAC groups. */
  groupCount: number;
  /** Number of TAC groups and parts that are not in the TAC. */
  total: number;
  /** CSS order on a narrow page. */
  order: number;
  onPick: (index: number) => void;
}

/** Text size of the parts, by the longest one. */
function partSize(texts: string[], isExtra: boolean): string {
  const longest = Math.max(0, ...texts.map((text) => text.length));
  if (isExtra || longest > 10) {
    return 'bd-part--small';
  }
  return longest > 6 ? 'bd-part--medium' : 'bd-part--large';
}

/** One part: TAC text, meaning, and the piece of the file. */
function Part({ xml, part, text }: { xml: string; part: BreakdownPart; text: string }) {
  const isWritten = part.xmlStart !== null && part.xmlEnd !== null && !part.same;
  const empty = part.same ? BREAKDOWN_COPY.sameCode : BREAKDOWN_COPY.notWritten;
  return (
    <div
      className={`bd-part ${isWritten ? 'bd-part--written' : ''}`}
      data-testid="breakdown-part"
    >
      <div className={`bd-part__tac ${part.tac ? '' : 'bd-part__tac--again'}`}>
        {text}
      </div>
      <div className="bd-part__meaning">{part.meaning}</div>
      <div
        className={isWritten ? 'wp-code bd-part__code' : 'wp-mono bd-part__none'}
        data-testid="breakdown-part-xml"
      >
        {isWritten ? xml.slice(Number(part.xmlStart), Number(part.xmlEnd)) : empty}
      </div>
    </div>
  );
}

/**
 * Chosen group with buttons to the group before it and after it.
 * @example
 * // <BreakdownPanel xml={xml} group={group} index={0} groupCount={12} total={15} order={3} onPick={() => {}} />
 */
export function BreakdownPanel(props: BreakdownPanelProps) {
  const { xml, group, index, total, order, onPick } = props;
  const isExtra = index >= props.groupCount;
  const texts = group.parts.map((part) => part.tac || group.value);
  return (
    <section
      className="wp-panel bd-panel"
      aria-live="polite"
      aria-label={BREAKDOWN_COPY.chosenGroup}
      style={{ '--bd-order': order } as CSSProperties}
      data-testid="breakdown-panel"
    >
      <div className="bd-panel__head">
        <h2 className="bd-panel__title">{group.words}</h2>
        <span className="bd-panel__count" data-testid="breakdown-count">
          {isExtra ? '' : groupCount(index + 1, props.groupCount)}
        </span>
        <button
          type="button"
          className="bd-step"
          aria-label={BREAKDOWN_COPY.previousGroup}
          disabled={index === 0}
          onClick={() => onPick(index - 1)}
        >
          <WorkIcon name="previous" />
        </button>
        <button
          type="button"
          className="bd-step"
          aria-label={BREAKDOWN_COPY.nextGroup}
          disabled={index === total - 1}
          onClick={() => onPick(index + 1)}
        >
          <WorkIcon name="next" />
        </button>
      </div>
      <div
        className={`bd-parts ${partSize(texts, isExtra)} ${isExtra ? 'bd-parts--extra' : ''}`}
      >
        {group.parts.map((part, place) => (
          <Part
            key={`${part.tac}-${part.meaning}`}
            xml={xml}
            part={part}
            text={String(texts[place])}
          />
        ))}
      </div>
      {group.note ? <p className="bd-panel__note">{group.note}</p> : null}
    </section>
  );
}
