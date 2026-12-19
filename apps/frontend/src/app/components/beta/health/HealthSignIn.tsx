/**
 * Locked panel inside a Station health drawer for a signed-out operator,
 * drawn like the design's Dissemination sign-in panel.
 * [Corpus: ui-style §Sign-in] [Corpus: fr FR-090..FR-097]
 */

import { Button } from '@/app/components/ui/button';
import { SH_LOCK } from '@/utils/stationHealthPageCopyForms';
import { LockIcon } from '../BetaIcons';

/**
 * Props for {@link HealthSignIn}.
 * @example
 * const _ = true;
 */
export interface HealthSignInProps {
  /** Heading. */
  title: string;
  /** Sentence under the heading. */
  text: string;
  /** Open the sign-in page. */
  onSignIn: () => void;
  /** Test id. */
  testId: string;
}

/**
 * Sign-in panel.
 *
 * @param props - See {@link HealthSignInProps}
 * @example
 * const _ = true;
 */
export function HealthSignIn({ title, text, onSignIn, testId }: HealthSignInProps) {
  return (
    <section
      aria-labelledby={`${testId}-h`}
      className="bp-panel bp-edge bp-edge-selected"
      data-testid={testId}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 'calc(12 * var(--px)) calc(16 * var(--px))',
          padding: 'calc(20 * var(--px)) calc(16 * var(--px))',
        }}
      >
        <LockIcon />
        <div style={{ flex: '1 1 calc(220 * var(--px))' }}>
          <h3
            id={`${testId}-h`}
            className="bp-verdict__head"
            style={{ fontSize: '1.25rem' }}
          >
            {title}
          </h3>
          <p className="bp-fg-secondary" style={{ margin: 'calc(4 * var(--px)) 0 0' }}>
            {text}
          </p>
        </div>
        <Button onClick={onSignIn} data-testid={`${testId}-sign-in`}>
          {SH_LOCK.signIn}
        </Button>
      </div>
    </section>
  );
}
