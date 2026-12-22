/**
 * Building blocks of the Beta pages, drawn as the design draws them:
 * page frame and head, Beta notice, verdict panel, tag, accordion
 * section and segmented buttons.
 * [Corpus: ui-style §Page frame] [Corpus: fr FR-083]
 */

import type { ReactNode } from 'react';

import type { AppView } from '@/utils/appRoutes';
import { BETA_FEEDBACK_ISSUES_URL } from '@/utils/betaFeedback';
import {
  BETA_NOTICE_FEEDBACK,
  BETA_NOTICE_MORE,
  BETA_NOTICE_NOT_YET,
  BETA_NOTICE_WHAT_BETA_MEANS,
  BETA_NOTICE_WORKS_NOW,
  BETA_TAG_LABEL,
} from '@/utils/betaPagesCopy';
import { ShellLink } from '../ShellLink';
import { Chevron } from './BetaIcons';
import './beta-pages.css';

/**
 * Colour role of a tag, a verdict, or a status text.
 * @example
 * const _ = true;
 */
export type BetaTone =
  | 'ok'
  | 'bad'
  | 'warn'
  | 'info'
  | 'neutral'
  | 'beta'
  | 'step'
  | 'todo'
  | 'outline';

/**
 * Left-edge colour of a panel.
 * @example
 * const _ = true;
 */
export type BetaEdge =
  | 'ok'
  | 'bad'
  | 'warn'
  | 'info'
  | 'neutral'
  | 'quiet'
  | 'selected';

/**
 * Props for {@link BetaPageFrame}.
 * @example
 * const _ = true;
 */
export interface BetaPageFrameProps {
  /** Page id used for the test id and heading id. */
  pageId: string;
  /** Page content. */
  children: ReactNode;
}

/**
 * The `<main>` element of a Beta page.
 *
 * @param props.pageId - Page id used for the test id and heading id
 * @param props.children - Page content
 * @example
 * const _ = true;
 */
export function BetaPageFrame({ pageId, children }: BetaPageFrameProps) {
  return (
    <main
      className="shell-content--framed bp-page"
      data-testid={`${pageId}-page`}
      aria-labelledby={`${pageId}-page-title`}
    >
      {children}
    </main>
  );
}

/**
 * Props for {@link BetaTag}.
 * @example
 * const _ = true;
 */
export interface BetaTagProps {
  /** Colour role. */
  tone: BetaTone;
  /** Tag text. */
  children: ReactNode;
  /** Extra class names. */
  className?: string;
  /** Test id. */
  testId?: string;
}

/**
 * Short label on a coloured ground.
 *
 * @param props.tone - Colour role
 * @param props.children - Tag text
 * @param props.className - Extra class names
 * @param props.testId - Test id
 * @example
 * const _ = true;
 */
export function BetaTag({ tone, children, className, testId }: BetaTagProps) {
  return (
    <span
      className={`bp-tag bp-tone-${tone}${className ? ` ${className}` : ''}`}
      data-testid={testId}
    >
      {children}
    </span>
  );
}

/**
 * Props for {@link BetaPageHead}.
 * @example
 * const _ = true;
 */
export interface BetaPageHeadProps {
  /** Page id; the heading id is `${pageId}-page-title`. */
  pageId: string;
  /** Page title. */
  title: string;
  /** Show the Beta tag after the title. */
  beta?: boolean;
  /** Line under the title. */
  sub?: ReactNode;
  /** Breadcrumb above the title. */
  crumb?: ReactNode;
  /** Buttons and controls on the right. */
  actions?: ReactNode;
}

/**
 * Title block of a Beta page with its controls.
 *
 * @param props.pageId - Page id
 * @param props.title - Page title
 * @param props.beta - Show the Beta tag
 * @param props.sub - Line under the title
 * @param props.crumb - Breadcrumb above the title
 * @param props.actions - Controls on the right
 * @example
 * const _ = true;
 */
export function BetaPageHead({
  pageId,
  title,
  beta = true,
  sub,
  crumb,
  actions,
}: BetaPageHeadProps) {
  return (
    <div className="bp-head">
      <div>
        {crumb}
        <h1 id={`${pageId}-page-title`} className="bp-h1">
          {title}{' '}
          {beta ? (
            <BetaTag tone="beta" testId={`${pageId}-beta-tag`}>
              {BETA_TAG_LABEL}
            </BetaTag>
          ) : null}
        </h1>
        {sub ? (
          <p className="bp-sub1" data-testid={`${pageId}-sub`}>
            {sub}
          </p>
        ) : null}
      </div>
      {actions ? <div className="bp-actions">{actions}</div> : null}
    </div>
  );
}

/**
 * Props for {@link BetaNotice}.
 * @example
 * const _ = true;
 */
export interface BetaNoticeProps {
  /** Page id for test ids. */
  pageId: string;
  /** Sentence in the closed summary. */
  summary: string;
  /** Parts that work. */
  worksNow: readonly string[];
  /** Parts that do not work yet; an empty list hides the column. */
  notYet: readonly string[];
  /** Open a page without a reload. */
  onNavigate: (view: AppView) => void;
}

/**
 * Yellow "Still being tested" notice that opens to say what works.
 *
 * @param props.pageId - Page id for test ids
 * @param props.summary - Sentence in the closed summary
 * @param props.worksNow - Parts that work
 * @param props.notYet - Parts that do not work yet
 * @param props.onNavigate - Open a page without a reload
 * @example
 * const _ = true;
 */
export function BetaNotice({
  pageId,
  summary,
  worksNow,
  notYet,
  onNavigate,
}: BetaNoticeProps) {
  return (
    <details className="bp-panel bp-notice" data-testid={`${pageId}-beta-notice`}>
      <summary className="bp-summary">
        <BetaTag tone="beta">{BETA_TAG_LABEL}</BetaTag>
        <span className="bp-grow" style={{ minWidth: 0 }}>
          {summary}
        </span>
        <span className="bp-summary__more">{BETA_NOTICE_MORE}</span>
      </summary>
      <div className="bp-notice__grid">
        <div>
          <div className="bp-notice__h">
            <span aria-hidden="true">✓ </span>
            {BETA_NOTICE_WORKS_NOW}
          </div>
          <ul>
            {worksNow.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
        {notYet.length > 0 ? (
          <div>
            <div className="bp-notice__h">
              <span aria-hidden="true">○ </span>
              {BETA_NOTICE_NOT_YET}
            </div>
            <ul>
              {notYet.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
      <p className="bp-notice__links">
        <a href={BETA_FEEDBACK_ISSUES_URL} target="_blank" rel="noopener noreferrer">
          {BETA_NOTICE_FEEDBACK}
        </a>
        {' · '}
        <ShellLink view="help" onNavigate={onNavigate}>
          {BETA_NOTICE_WHAT_BETA_MEANS}
        </ShellLink>
      </p>
    </details>
  );
}

/**
 * Props for {@link BetaVerdict}.
 * @example
 * const _ = true;
 */
export interface BetaVerdictProps {
  /** Colour role of the panel. */
  tone: 'ok' | 'bad' | 'warn' | 'info' | 'neutral';
  /** Heading id. */
  headingId: string;
  /** Big line. */
  head: ReactNode;
  /** Line under it. */
  sub?: ReactNode;
  /** Announce changes of the heading to screen readers. */
  live?: boolean;
  /** Button on the right. */
  action?: ReactNode;
  /** Content under the coloured part, such as tiles. */
  children?: ReactNode;
  /** Accessible name of the section when it has no heading id. */
  testId?: string;
}

const VERDICT_EDGE: Record<BetaVerdictProps['tone'], BetaEdge> = {
  ok: 'ok',
  bad: 'bad',
  warn: 'warn',
  info: 'info',
  neutral: 'quiet',
};

/**
 * Coloured panel that says how things stand.
 *
 * @param props.tone - Colour role
 * @param props.headingId - Heading id
 * @param props.head - Big line
 * @param props.sub - Line under it
 * @param props.live - Announce heading changes
 * @param props.action - Button on the right
 * @param props.children - Content under the coloured part
 * @param props.testId - Test id
 * @example
 * const _ = true;
 */
export function BetaVerdict({
  tone,
  headingId,
  head,
  sub,
  live = false,
  action,
  children,
  testId,
}: BetaVerdictProps) {
  return (
    <section
      aria-labelledby={headingId}
      className={`bp-panel bp-edge bp-edge-${VERDICT_EDGE[tone]}`}
      data-testid={testId}
      data-tone={tone}
    >
      <div className={`bp-verdict bp-verdict--${tone}`}>
        <div className="bp-verdict__text">
          <h2
            id={headingId}
            className="bp-verdict__head"
            role={live ? 'status' : undefined}
          >
            {head}
          </h2>
          {sub ? <p className="bp-verdict__sub">{sub}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/**
 * Props for {@link BetaAccordion}.
 * @example
 * const _ = true;
 */
export interface BetaAccordionProps {
  /** Id prefix for the button and the region. */
  id: string;
  /** Small grey line above the summary. */
  kicker: string;
  /** Summary line. */
  line: ReactNode;
  /** Tag at the start of the row. */
  tag: ReactNode;
  /** Whether the section is open. */
  open: boolean;
  /** Toggle the section. */
  onToggle: () => void;
  /** Left-edge colour. */
  edge: BetaEdge;
  /** Use the taller 64px row. */
  tall?: boolean;
  /** Content shown when open. */
  children?: ReactNode;
  /** Test id of the section. */
  testId?: string;
}

/**
 * Panel with a heading button that opens and closes its content.
 *
 * @param props.id - Id prefix
 * @param props.kicker - Small grey line
 * @param props.line - Summary line
 * @param props.tag - Tag at the start of the row
 * @param props.open - Whether the section is open
 * @param props.onToggle - Toggle the section
 * @param props.edge - Left-edge colour
 * @param props.tall - Use the taller row
 * @param props.children - Content shown when open
 * @param props.testId - Test id of the section
 * @example
 * const _ = true;
 */
export function BetaAccordion({
  id,
  kicker,
  line,
  tag,
  open,
  onToggle,
  edge,
  tall = true,
  children,
  testId,
}: BetaAccordionProps) {
  return (
    <section className={`bp-panel bp-edge bp-edge-${edge}`} data-testid={testId}>
      <h2 className="bp-acc-h">
        <button
          type="button"
          id={`${id}-btn`}
          className={`bp-acc${tall ? ' bp-qrow' : ''}`}
          aria-expanded={open}
          aria-controls={`${id}-region`}
          onClick={onToggle}
          data-testid={testId ? `${testId}-toggle` : undefined}
        >
          {tag}
          <span className="bp-acc__text">
            <span className="bp-acc__kicker">{kicker}</span>
            <span className="bp-acc__line">{line}</span>
          </span>
          <Chevron />
        </button>
      </h2>
      {open ? (
        <div
          id={`${id}-region`}
          role="region"
          aria-labelledby={`${id}-btn`}
          className="bp-reveal"
        >
          {children}
        </div>
      ) : null}
    </section>
  );
}

export { BetaMark, BetaSegGroup } from './BetaControls';
export type { BetaMarkProps, BetaSegGroupProps, BetaSegOption } from './BetaControls';
