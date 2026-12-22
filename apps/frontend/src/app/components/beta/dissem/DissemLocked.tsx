/**
 * Dissemination page for a guest: the lock panel, the three greyed steps
 * and the "Without signing in" panel (design account=out).
 * [Corpus: ui-style] [Corpus: fr FR-090..FR-097]
 */

import type { AppView } from '@/utils/appRoutes';
import { DC } from '@/utils/disseminationPageCopy';
import { ShellLink } from '../../ShellLink';
import { Button } from '../../ui/button';
import { LockIcon } from '../BetaIcons';

/**
 * Props for {@link DissemLocked}.
 * @example
 * const _ = true;
 */
export interface DissemLockedProps {
  /** Open a page without a reload. */
  onNavigate: (view: AppView) => void;
}

const LOCKED_STEPS = [DC.step1, DC.step2, DC.lockStep3];

/**
 * Lock panel and the guest note.
 *
 * @param props.onNavigate - Open a page without a reload
 * @example
 * const _ = true;
 */
export function DissemLocked({ onNavigate }: DissemLockedProps) {
  return (
    <>
      <section
        aria-labelledby="dissem-lock-h"
        className="bp-panel bp-edge bp-edge-selected"
        data-testid="dissem-locked"
      >
        <div className="bp-verdict">
          <LockIcon />
          <div className="bp-verdict__text">
            <h2 id="dissem-lock-h" className="bp-verdict__head">
              {DC.lockHead}
            </h2>
            <p
              className="bp-fg-secondary"
              style={{ margin: 'calc(4 * var(--px)) 0 0' }}
            >
              {DC.lockSub}
            </p>
          </div>
          <div className="bp-actions">
            <Button variant="outline" asChild>
              <ShellLink
                view="register"
                onNavigate={onNavigate}
                data-testid="dissem-create-account"
              >
                {DC.createAccount}
              </ShellLink>
            </Button>
            <Button asChild>
              <ShellLink
                view="login"
                onNavigate={onNavigate}
                data-testid="dissem-sign-in"
              >
                {DC.signIn}
              </ShellLink>
            </Button>
          </div>
        </div>
        {LOCKED_STEPS.map((label, index) => (
          <div
            key={label}
            className="bp-bar bp-rule-top bp-fg-muted"
            style={{ minHeight: 'calc(52 * var(--px))', paddingBlock: 0 }}
            data-testid={`dissem-locked-step${index + 1}`}
          >
            <span
              className="bp-tag bp-tone-neutral bp-fg-muted"
              style={{ width: 'calc(40 * var(--px))' }}
            >
              {index + 1}
            </span>
            <span className="bp-grow" style={{ minWidth: 0 }}>
              {label}
            </span>
            <span className="bp-small">{DC.needsSignIn}</span>
          </div>
        ))}
      </section>
      <section
        className="bp-panel bp-edge bp-edge-neutral"
        style={{ padding: 'calc(16 * var(--px))' }}
        data-testid="dissem-without-sign-in"
      >
        <h2
          style={{
            margin: '0 0 calc(6 * var(--px))',
            fontSize: '1rem',
            fontWeight: 600,
          }}
        >
          {DC.withoutHead}
        </h2>
        <p className="bp-fg-secondary" style={{ margin: 0 }}>
          {DC.withoutBefore}
          <ShellLink
            view="converter"
            onNavigate={onNavigate}
            data-testid="dissem-convert-link"
          >
            {DC.withoutLink}
          </ShellLink>
          {DC.withoutAfter}
        </p>
      </section>
    </>
  );
}
