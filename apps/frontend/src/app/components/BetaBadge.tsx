/**
 * Compact Beta badge (+ optional GitHub feedback link) for operator surfaces.
 */

import { Badge } from './ui/badge';
import {
  BETA_BADGE_LABEL,
  BETA_FEEDBACK_HELP,
  BETA_FEEDBACK_ISSUES_URL,
  BETA_FEEDBACK_LINK_LABEL,
} from '@/utils/betaFeedback';

/**
 * Type `BetaBadgeProps`.
 * @example
 * const _ = true;
 */
export interface BetaBadgeProps {
  /** When true, render a short help line + Issues link under/beside the badge. */
  showHelp?: boolean;
  /** Extra class names on the outer wrapper. */
  className?: string;
}

/**
 * Render a Beta badge and optional feedback help link.
 *
 * @param props.showHelp - Include help sentence + Issues link
 * @param props.className - Wrapper className
 * @example
 * const _ = true;
 */
export function BetaBadge({ showHelp = false, className }: BetaBadgeProps) {
  return (
    <span
      className={className ?? 'inline-flex flex-wrap items-center gap-2'}
      data-testid="beta-badge-root"
    >
      <Badge
        variant="outline"
        data-testid="beta-badge"
        className="border-warning-border text-beta-text"
      >
        {BETA_BADGE_LABEL}
      </Badge>
      {showHelp ? (
        <span
          className="text-xs text-muted-foreground"
          data-testid="beta-feedback-help"
        >
          {BETA_FEEDBACK_HELP}{' '}
          <a
            href={BETA_FEEDBACK_ISSUES_URL}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="beta-feedback-link"
            className="underline underline-offset-2 hover:text-foreground"
          >
            {BETA_FEEDBACK_LINK_LABEL}
          </a>
        </span>
      ) : null}
    </span>
  );
}
