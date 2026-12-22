/**
 * Dissemination page (`/dissemination`): prepare a bulletin (reports,
 * heading, channel) and save it as a draft. Sending is not connected: the
 * send button stays disabled. A guest sees the sign-in panel.
 * [Corpus: ui-style] [Corpus: api] [Corpus: fr FR-090..FR-097]
 * [Corpus: tech-spec TR-13..TR-16] [Corpus: dissemination-posture] [Corpus: tests]
 */

import type { AppView } from '@/utils/appRoutes';
import { BETA_LOADING_LABEL, BETA_RETRY_LABEL } from '@/utils/betaPagesCopy';
import { DC } from '@/utils/disseminationPageCopy';
import { ShellLink } from '../../ShellLink';
import { Button } from '../../ui/button';
import { BetaPageFrame, BetaPageHead } from '../BetaPrimitives';
import { DissemLocked } from './DissemLocked';
import { DissemWorkspace } from './DissemWorkspace';
import { useDissemData } from './useDissemData';

/**
 * Props for {@link DisseminationPage}.
 * @example
 * const _ = true;
 */
export interface DisseminationPageProps {
  /** Open a page without a reload. */
  onNavigate: (view: AppView, search?: string) => void;
  /** Bearer token of the signed-in operator; undefined for a guest. */
  accessToken?: string;
}

/**
 * Props for {@link SignedIn}.
 * @example
 * const _ = true;
 */
interface SignedInProps {
  /** Bearer token. */
  token: string;
  /** Open a page without a reload. */
  onNavigate: (view: AppView) => void;
}

/**
 * Signed-in page: loading, error with retry, or the workspace.
 *
 * @param props.token - Bearer token
 * @param props.onNavigate - Open a page without a reload
 * @example
 * const _ = true;
 */
function SignedIn({ token, onNavigate }: SignedInProps) {
  const { load, retry } = useDissemData(token);
  if (load.kind === 'ready') {
    return <DissemWorkspace token={token} data={load.data} onNavigate={onNavigate} />;
  }
  return (
    <>
      <BetaPageHead pageId="dissem" title={DC.title} />
      {load.kind === 'loading' ? (
        <p
          role="status"
          className="bp-fg-muted"
          style={{ margin: 0 }}
          data-testid="dissem-loading"
        >
          {BETA_LOADING_LABEL}
        </p>
      ) : (
        <section
          className="bp-panel bp-edge bp-edge-bad bp-bar"
          data-testid="dissem-error"
        >
          <p
            role="alert"
            className="bp-grow"
            style={{ margin: 0 }}
            data-testid="dissem-error-text"
          >
            {load.error.message}
          </p>
          {load.error.signIn ? (
            <Button asChild>
              <ShellLink
                view="login"
                onNavigate={onNavigate}
                data-testid="dissem-error-sign-in"
              >
                {DC.signIn}
              </ShellLink>
            </Button>
          ) : (
            <Button variant="outline" onClick={retry} data-testid="dissem-retry">
              {BETA_RETRY_LABEL}
            </Button>
          )}
        </section>
      )}
    </>
  );
}

/**
 * Dissemination page.
 *
 * @param props.onNavigate - Open a page without a reload
 * @param props.accessToken - Bearer token, or undefined for a guest
 * @example
 * const _ = true;
 */
export function DisseminationPage({ onNavigate, accessToken }: DisseminationPageProps) {
  return (
    <BetaPageFrame pageId="dissem">
      {accessToken ? (
        <SignedIn token={accessToken} onNavigate={onNavigate} />
      ) : (
        <>
          <BetaPageHead pageId="dissem" title={DC.title} />
          <DissemLocked onNavigate={onNavigate} />
        </>
      )}
    </BetaPageFrame>
  );
}
