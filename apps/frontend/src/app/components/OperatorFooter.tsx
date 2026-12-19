/**
 * Shared page footer: GitHub, PyPI, API, Privacy, Feedback, and Terms.
 * One line at the bottom of every page. Feedback opens a dialog.
 * [Corpus: ui-style §Page footer]
 * @example
 * const _ = true;
 */

import { Fragment, useState, type ReactNode } from 'react';

import { FeedbackDialog } from './FeedbackDialog';
import { getApiBaseUrl } from '@/utils/apiBase';
import { FEEDBACK_OPEN_LABEL } from '@/utils/betaFeedback';
import {
  SHELL_FOOTER_LABELS,
  SHELL_GITHUB_URL,
  SHELL_PYPI_URL,
} from '@/utils/shellNav';

/**
 * Type `OperatorFooterProps`.
 * @example
 * const _ = true;
 */
export interface OperatorFooterProps {
  onOpenPrivacy: () => void;
  onOpenTerms: () => void;
}

const FOOTER_BUTTON_CLASS =
  'link-underline cursor-pointer text-sm font-normal text-link hover:text-primary-hover';

/**
 * Link to a public project page in a new tab.
 */
function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

/**
 * Footer links on every page. Feedback opens a dialog.
 * @param props.onOpenPrivacy - Open the Privacy page
 * @param props.onOpenTerms - Open terms of service
 * @example
 * const _ = true;
 */
export function OperatorFooter({ onOpenPrivacy, onOpenTerms }: OperatorFooterProps) {
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  const links = [
    <ExternalLink key="github" href={SHELL_GITHUB_URL}>
      {SHELL_FOOTER_LABELS.github}
    </ExternalLink>,
    <ExternalLink key="pypi" href={SHELL_PYPI_URL}>
      {SHELL_FOOTER_LABELS.pypi}
    </ExternalLink>,
    <ExternalLink key="api" href={`${getApiBaseUrl()}/docs`}>
      {SHELL_FOOTER_LABELS.api}
    </ExternalLink>,
    <a
      key="privacy"
      href="/privacy"
      data-testid="footer-privacy"
      onClick={(event) => {
        event.preventDefault();
        onOpenPrivacy();
      }}
    >
      {SHELL_FOOTER_LABELS.privacy}
    </a>,
    <button
      key="feedback"
      type="button"
      className={FOOTER_BUTTON_CLASS}
      onClick={() => setFeedbackOpen(true)}
      aria-label={FEEDBACK_OPEN_LABEL}
      data-testid="footer-feedback"
    >
      {SHELL_FOOTER_LABELS.feedback}
    </button>,
    <button
      key="terms"
      type="button"
      className={FOOTER_BUTTON_CLASS}
      onClick={onOpenTerms}
      aria-label="Open terms of service"
    >
      {SHELL_FOOTER_LABELS.terms}
    </button>,
  ];

  return (
    <footer className="shell-footer" data-testid="operator-footer">
      <div
        role="group"
        aria-label="Site links"
        className="flex flex-row flex-wrap items-center justify-center gap-x-[0.429rem]"
        data-testid="operator-footer-links"
      >
        {links.map((link, index) => (
          <Fragment key={link.key}>
            {index > 0 ? <span aria-hidden="true">·</span> : null}
            {link}
          </Fragment>
        ))}
      </div>
      <FeedbackDialog isOpen={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </footer>
  );
}
