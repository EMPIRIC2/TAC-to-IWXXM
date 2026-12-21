/**
 * Help page: six sections, one open at a time, with the walkthrough video
 * slot and links for when the operator is still stuck.
 * [Corpus: fr FR-101 FR-084] [Corpus: ui-style §Help]
 */

import { useState } from 'react';

import type { AppView } from '@/utils/appRoutes';
import {
  HELP_COPY,
  HELP_SECTIONS,
  HELP_TRANSCRIPT_URL,
  type HelpPart,
  type HelpSection,
} from '@/utils/helpPageCopy';
import { trackUsage } from '@/utils/usageAnalytics';
import { FeedbackDialog } from './FeedbackDialog';
import { AccordionPanel, PageHead } from './page/PageParts';
import { useSingleOpen } from '@/hooks/useSingleOpen';
import { ShellLink } from './ShellLink';

/**
 * Props for {@link HelpPage}.
 * @example
 * const _ = true;
 */
export interface HelpPageProps {
  /** Open a page without a reload. */
  onNavigate: (view: AppView) => void;
}

/**
 * One part of a help line.
 */
function Part({
  part,
  onNavigate,
}: {
  part: HelpPart;
  onNavigate: HelpPageProps['onNavigate'];
}) {
  if (typeof part === 'string') {
    return <>{part}</>;
  }
  if ('link' in part) {
    return (
      <ShellLink view={part.link} onNavigate={onNavigate}>
        {part.text}
      </ShellLink>
    );
  }
  if ('mono' in part) {
    return <span className="pg-mono">{part.mono}</span>;
  }
  return <b>{part.bold}</b>;
}

/**
 * Body list of one section.
 */
function SectionBody({
  section,
  onNavigate,
}: {
  section: HelpSection;
  onNavigate: HelpPageProps['onNavigate'];
}) {
  const List = section.ordered ? 'ol' : 'ul';
  return (
    <List className="pg-hbody">
      {section.lines.map((line, index) => (
        <li key={index}>
          {line.map((part, partIndex) => (
            <Part key={partIndex} part={part} onNavigate={onNavigate} />
          ))}
        </li>
      ))}
    </List>
  );
}

/**
 * Help page.
 *
 * @param props.onNavigate - Open a page without a reload
 * @example
 * const _ = true;
 */
export function HelpPage({ onNavigate }: HelpPageProps) {
  const [open, toggle] = useSingleOpen<HelpSection['id']>();
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  return (
    <main className="pg" data-testid="help-page" aria-labelledby="help-page-title">
      <PageHead titleId="help-page-title" title={HELP_COPY.title} />
      <div className="pg-cols">
        <div className="pg-maincol pg-stack">
          {HELP_SECTIONS.map((section) => (
            <AccordionPanel
              key={section.id}
              testId={`help-section-${section.id}`}
              label={section.label}
              answer={section.answer}
              open={open === section.id}
              onToggle={() => {
                if (open !== section.id) {
                  trackUsage('help_opened', '/help');
                }
                toggle(section.id);
              }}
            >
              <SectionBody section={section} onNavigate={onNavigate} />
            </AccordionPanel>
          ))}
        </div>
        <div className="pg-side">
          <section aria-labelledby="help-video-heading" className="pg-panel pg-card">
            <h2 id="help-video-heading" className="pg-h2">
              {HELP_COPY.videoHeading}
            </h2>
            <div className="pg-video" data-testid="help-video-slot">
              {HELP_COPY.videoSlot}
            </div>
            <p className="pg-hint" style={{ margin: 0 }}>
              <a href={HELP_TRANSCRIPT_URL} target="_blank" rel="noopener noreferrer">
                {HELP_COPY.transcript}
              </a>{' '}
              · {HELP_COPY.captions}
            </p>
          </section>
          <div className="pg-panel pg-card" style={{ gap: 'calc(8 * var(--px))' }}>
            <span style={{ fontWeight: 500 }}>{HELP_COPY.stuckHeading}</span>
            <ShellLink view="dictionary" onNavigate={onNavigate}>
              Code names
            </ShellLink>
            <ShellLink view="catalog" onNavigate={onNavigate}>
              Rule catalogs
            </ShellLink>
            <ShellLink
              view="glossary"
              onNavigate={onNavigate}
              data-testid="help-glossary-link"
            >
              {HELP_COPY.glossary}
            </ShellLink>
            <a
              href="#feedback"
              data-testid="help-feedback-link"
              onClick={(event) => {
                event.preventDefault();
                setFeedbackOpen(true);
              }}
            >
              {HELP_COPY.feedback}
            </a>
          </div>
        </div>
      </div>
      <FeedbackDialog isOpen={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </main>
  );
}
