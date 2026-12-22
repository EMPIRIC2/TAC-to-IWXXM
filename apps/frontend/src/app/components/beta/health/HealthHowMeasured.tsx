/**
 * Station health "How each metric is measured" section: definitions, the
 * target from the API with its to-do note, and the sources.
 * [Corpus: ui-style §Accordions] [Corpus: fr FR-090..FR-097]
 */

import { ShellLink } from '@/app/components/ShellLink';
import type { AppView } from '@/utils/appRoutes';
import { formatPct } from '@/utils/stationHealthPageCells';
import {
  confirmNote,
  fill,
  SH,
  SH_HOW_AFTER,
  SH_HOW_BEFORE,
  SH_HOW_MIDDLE,
  SH_HOW_SYNTAX,
} from '@/utils/stationHealthPageCopy';
import { BetaAccordion, BetaTag } from '../BetaPrimitives';

/**
 * Props for {@link HealthHowMeasured}.
 * @example
 * const _ = true;
 */
export interface HealthHowMeasuredProps {
  /** Target percent. */
  target: number;
  /** Target to-do note. */
  targetNote: string;
  /** Whether the section is open. */
  open: boolean;
  /** Open or close the section. */
  onToggle: () => void;
  /** Open a page without a reload. */
  onNavigate: (view: AppView) => void;
}

/**
 * Definitions section.
 *
 * @param props - See {@link HealthHowMeasuredProps}
 * @example
 * const _ = true;
 */
export function HealthHowMeasured({
  target,
  targetNote,
  open,
  onToggle,
  onNavigate,
}: HealthHowMeasuredProps) {
  const t = formatPct(target);
  return (
    <BetaAccordion
      id="health-how"
      kicker={SH.howKicker}
      line={fill(SH.howLine, { t })}
      tag={<BetaTag tone="neutral">?</BetaTag>}
      open={open}
      onToggle={onToggle}
      edge="quiet"
      testId="health-how"
    >
      <dl className="bp-dl" data-testid="health-how-list">
        {SH_HOW_BEFORE.map((row) => (
          <div key={row.dt} style={{ display: 'contents' }}>
            <dt>{row.dt}</dt>
            <dd>{row.dd}</dd>
          </div>
        ))}
        <dt>{SH_HOW_SYNTAX.dt}</dt>
        <dd>
          {SH_HOW_SYNTAX.before}
          <ShellLink view="catalog" onNavigate={onNavigate}>
            {SH.ruleCatalogs}
          </ShellLink>
          {SH_HOW_SYNTAX.after}
        </dd>
        {SH_HOW_MIDDLE.map((row) => (
          <div key={row.dt} style={{ display: 'contents' }}>
            <dt>{row.dt}</dt>
            <dd>{row.dd}</dd>
          </div>
        ))}
        <dt>{SH.targetDt}</dt>
        <dd data-testid="health-how-target">
          {fill(SH.targetDd, { t }) + confirmNote(targetNote, true)}
        </dd>
        {SH_HOW_AFTER.map((row) => (
          <div key={row.dt} style={{ display: 'contents' }}>
            <dt>{row.dt}</dt>
            <dd>{row.dd}</dd>
          </div>
        ))}
      </dl>
      <p
        className="bp-small"
        style={{ margin: 0, padding: '0 calc(16 * var(--px)) calc(14 * var(--px))' }}
      >
        {SH.sources}
      </p>
    </BetaAccordion>
  );
}
