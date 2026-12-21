/**
 * Profile: the account (signed in or not), every setting linked in one
 * place, Your data, and a setup checklist.
 * [Corpus: fr FR-098] [Corpus: tech-spec TR-18] [Corpus: ui-style §Profile]
 */

import {
  ChevronRight,
  FlaskConical,
  Globe,
  Shield,
  SlidersHorizontal,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

import { useAppPreferences } from '@/hooks/useAppPreferences';
import { useConsent } from '@/hooks/useConsent';
import { useDisplayPreferences } from '@/hooks/useDisplayPreferences';
import {
  initialsFor,
  loadAccountDetails,
  type AccountDetails,
} from '@/utils/accountApi';
import { formatUtcTime } from '@/utils/appPreferences';
import type { AppView } from '@/utils/appRoutes';
import {
  PROFILE_COPY,
  betaSummary,
  preferencesSummary,
  privacySummary,
  setupItems,
} from '@/utils/profilePageCopy';
import { PREFS_OPEN_SECTION_KEY } from '@/utils/preferencesDraft';
import { signOutWithScope } from '@/utils/supabase/logout';
import { PageHead } from './page/PageParts';
import { useSingleOpen } from '@/hooks/useSingleOpen';
import { DetailsSection, RowIcon, SecuritySection } from './ProfileAccount';
import { DataSection } from './ProfileData';
import { ShellLink } from './ShellLink';
import { Button } from './ui/button';

/**
 * Props for {@link ProfilePage}.
 * @example
 * const _ = true;
 */
export interface ProfilePageProps {
  onNavigate: (view: AppView) => void;
  isGuest: boolean;
  userEmail: string;
  accessToken?: string;
  /** Clear the app session after a sign-out or account delete. */
  onSignedOut: () => void;
}

/**
 * One linked setting: icon, label, summary, and a chevron.
 */
function LinkRow(props: {
  view: AppView;
  onNavigate: (view: AppView) => void;
  icon: ReactNode;
  label: string;
  answer: string;
  testId: string;
  tag?: string;
}) {
  return (
    <section className="pg-panel pg-edge">
      <ShellLink
        view={props.view}
        onNavigate={props.onNavigate}
        className="pg-plink"
        data-testid={props.testId}
      >
        <RowIcon>{props.icon}</RowIcon>
        <span className="pg-acc-text">
          <span className="pg-acc-label">{props.label}</span>
          <span className="pg-acc-answer">{props.answer}</span>
        </span>
        {props.tag ? <span className="pg-tag pg-tag--beta">{props.tag}</span> : null}
        <ChevronRight size={18} aria-hidden="true" className="pg-muted" />
      </ShellLink>
    </section>
  );
}

/**
 * Account panel at the top.
 */
function AccountPanel(props: {
  details: AccountDetails | null;
  email: string;
  signedIn: boolean;
  loadedAt: Date | null;
  showLocal: boolean;
  onSignOut: () => void;
  onNavigate: (view: AppView) => void;
}) {
  if (!props.signedIn) {
    return (
      <section
        aria-label="Your account"
        className="pg-panel pg-edge pg-edge--muted"
        data-testid="profile-account-out"
      >
        <div className="pg-account pg-account--out">
          <div style={{ flex: '1 1 calc(280 * var(--px))' }}>
            <h2 className="pg-big">{PROFILE_COPY.outHead}</h2>
            <p
              className="pg-secondary"
              style={{ margin: 'calc(4 * var(--px)) 0 0', fontWeight: 600 }}
            >
              {PROFILE_COPY.outSub}
            </p>
          </div>
          <div className="pg-switch-row" style={{ gap: 'calc(8 * var(--px))' }}>
            <Button asChild variant="outline">
              <ShellLink
                view="register"
                onNavigate={props.onNavigate}
                data-testid="profile-create-account"
              >
                {PROFILE_COPY.createAccount}
              </ShellLink>
            </Button>
            <Button asChild>
              <ShellLink
                view="login"
                onNavigate={props.onNavigate}
                data-testid="profile-sign-in"
              >
                {PROFILE_COPY.signIn}
              </ShellLink>
            </Button>
          </div>
        </div>
      </section>
    );
  }
  const name = props.details?.name || props.email;
  const org = props.details?.organisation;
  return (
    <section
      aria-label="Your account"
      className="pg-panel pg-edge pg-edge--selected"
      data-testid="profile-account-in"
    >
      <div className="pg-account">
        <span aria-hidden="true" className="pg-avatar">
          {initialsFor(props.details?.name ?? '', props.email)}
        </span>
        <div style={{ flex: '1 1 calc(260 * var(--px))', minWidth: 0 }}>
          <h2 className="pg-big" data-testid="profile-name">
            {name}
          </h2>
          <p
            className="pg-secondary"
            style={{ margin: 'calc(2 * var(--px)) 0 0', overflowWrap: 'anywhere' }}
          >
            {props.email}
            {org ? ` · ${org}` : ''}
          </p>
          <p
            className="pg-ok"
            style={{ margin: 'calc(2 * var(--px)) 0 0', fontSize: '0.875rem' }}
          >
            <span aria-hidden="true">✓ </span>
            Signed in
            {props.loadedAt
              ? ` · synced ${formatUtcTime(props.loadedAt, props.showLocal)}`
              : ''}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          data-testid="profile-sign-out"
          onClick={props.onSignOut}
        >
          {PROFILE_COPY.signOut}
        </Button>
      </div>
    </section>
  );
}

/**
 * Setup checklist on the side.
 */
function SetupPanel({
  signedIn,
  hasName,
  hasConsent,
}: {
  signedIn: boolean;
  hasName: boolean;
  hasConsent: boolean;
}) {
  return (
    <aside className="pg-side">
      <section
        aria-labelledby="profile-setup-heading"
        className="pg-panel pg-edge pg-card--16"
        data-testid="profile-setup"
      >
        <h2
          id="profile-setup-heading"
          className="pg-h2"
          style={{ margin: '0 0 calc(8 * var(--px))', fontWeight: 600 }}
        >
          {PROFILE_COPY.setupHeading}
        </h2>
        <ul className="pg-list-rule pg-setup">
          {setupItems(signedIn, hasName, hasConsent).map((item) => (
            <li key={item.text}>
              <span
                aria-hidden="true"
                className={item.done ? 'pg-ok' : 'pg-todo'}
                style={{ width: 'calc(14 * var(--px))' }}
              >
                {item.done ? '✓' : '○'}
              </span>
              <span style={{ flex: '1 1 0', minWidth: 0 }}>{item.text}</span>
              <span
                className={item.done ? 'pg-ok' : 'pg-todo'}
                style={{ fontSize: '0.875rem' }}
              >
                {item.done ? PROFILE_COPY.done : PROFILE_COPY.todo}
              </span>
            </li>
          ))}
        </ul>
        <p className="pg-hint" style={{ marginTop: 'calc(10 * var(--px))' }}>
          {signedIn ? PROFILE_COPY.setupNoteIn : PROFILE_COPY.setupNoteOut}
        </p>
      </section>
    </aside>
  );
}

/**
 * Load the signed-in account once.
 */
function useAccount(signedIn: boolean): {
  details: AccountDetails | null;
  setDetails: (details: AccountDetails) => void;
  loadedAt: Date | null;
  failed: boolean;
} {
  const [details, setDetails] = useState<AccountDetails | null>(null);
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!signedIn) {
      return undefined;
    }
    let live = true;
    loadAccountDetails()
      .then((loaded) => {
        if (live) {
          setDetails(loaded);
          setLoadedAt(new Date());
        }
      })
      .catch(() => {
        if (live) {
          setFailed(true);
        }
      });
    return () => {
      live = false;
    };
  }, [signedIn]);
  return { details, setDetails, loadedAt, failed };
}

/**
 * Profile page.
 *
 * @param props - See {@link ProfilePageProps}
 * @example
 * const _ = true;
 */
export function ProfilePage(props: ProfilePageProps) {
  const signedIn = !props.isGuest;
  const [open, toggle] = useSingleOpen<'details' | 'security' | 'data'>();
  const [display] = useDisplayPreferences();
  const app = useAppPreferences();
  const consent = useConsent();
  const account = useAccount(signedIn);
  const email = account.details?.email || props.userEmail;

  const openBeta = (view: AppView) => {
    try {
      sessionStorage.setItem(PREFS_OPEN_SECTION_KEY, 'b');
    } catch {
      // Storage blocked: Preferences opens at Accessibility.
    }
    props.onNavigate(view);
  };

  const signOut = async (scope: 'local' | 'global') => {
    await signOutWithScope(scope);
    props.onSignedOut();
  };

  return (
    <main
      className="pg"
      data-testid="profile-page"
      aria-labelledby="profile-page-title"
    >
      <PageHead
        titleId="profile-page-title"
        title={PROFILE_COPY.title}
        sub={PROFILE_COPY.sub}
      />
      <AccountPanel
        details={account.details}
        email={email}
        signedIn={signedIn}
        loadedAt={account.loadedAt}
        showLocal={app.showLocalTime}
        onSignOut={() => void signOut('local')}
        onNavigate={props.onNavigate}
      />
      {account.failed ? (
        <p
          className="pg-status"
          data-tone="error"
          role="alert"
          data-testid="profile-load-failed"
        >
          {PROFILE_COPY.loadFailed}
        </p>
      ) : null}
      <div className="pg-cols">
        <div className="pg-maincol pg-stack">
          {signedIn && account.details ? (
            <>
              <DetailsSection
                key={account.details.email}
                details={account.details}
                open={open === 'details'}
                onToggle={() => toggle('details')}
                onSaved={account.setDetails}
              />
              <SecuritySection
                details={account.details}
                open={open === 'security'}
                onToggle={() => toggle('security')}
                showLocalTime={app.showLocalTime}
                onPasswordChanged={() => undefined}
                onSignOutEverywhere={() => void signOut('global')}
              />
            </>
          ) : null}
          <LinkRow
            view="preferences"
            onNavigate={props.onNavigate}
            testId="workbench-open-preferences"
            icon={<SlidersHorizontal size={18} aria-hidden="true" />}
            label={PROFILE_COPY.preferencesLabel}
            answer={preferencesSummary(display, app)}
          />
          <LinkRow
            view="preferences"
            onNavigate={openBeta}
            testId="profile-open-beta"
            icon={<FlaskConical size={18} aria-hidden="true" />}
            label={PROFILE_COPY.betaLabel}
            answer={betaSummary(display.showBeta)}
          />
          {signedIn ? (
            <LinkRow
              view="wis2"
              onNavigate={props.onNavigate}
              testId="profile-open-wis2"
              icon={<Globe size={18} aria-hidden="true" />}
              label={PROFILE_COPY.wis2Label}
              answer={PROFILE_COPY.wis2In}
              tag={PROFILE_COPY.beta}
            />
          ) : (
            <section className="pg-panel pg-edge" data-testid="profile-wis2-out">
              <div className="pg-plink pg-plink--off">
                <RowIcon>
                  <Globe size={18} aria-hidden="true" />
                </RowIcon>
                <span className="pg-acc-text">
                  <span className="pg-acc-label">{PROFILE_COPY.wis2Label}</span>
                  <span className="pg-acc-answer">{PROFILE_COPY.wis2Out}</span>
                </span>
                <span className="pg-tag pg-tag--beta">{PROFILE_COPY.beta}</span>
              </div>
            </section>
          )}
          <LinkRow
            view="privacy"
            onNavigate={props.onNavigate}
            testId="profile-open-privacy"
            icon={<Shield size={18} aria-hidden="true" />}
            label={PROFILE_COPY.privacyLabel}
            answer={privacySummary(consent)}
          />
          <DataSection
            open={open === 'data'}
            onToggle={() => toggle('data')}
            accessToken={signedIn ? props.accessToken : undefined}
            onAccountDeleted={() => void signOut('local')}
          />
        </div>
        <SetupPanel
          signedIn={signedIn}
          hasName={Boolean(account.details?.name)}
          hasConsent={consent !== null}
        />
      </div>
    </main>
  );
}
