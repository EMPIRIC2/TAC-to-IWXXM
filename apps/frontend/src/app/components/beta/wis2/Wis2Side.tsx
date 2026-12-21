/**
 * Side panels of the WIS2 setup page: links to WIS2 on the WMO website with
 * the leave-site alert, and the Save panel. The signed-out panel is here too.
 * [Corpus: ui-style §Dialogs] [Corpus: fr FR-097] [Corpus: dissemination-posture]
 */

import { useState } from 'react';

import { Button } from '@/app/components/ui/button';
import type { AppView } from '@/utils/appRoutes';
import { WIS2_TEXT, wis2Fill } from '@/utils/wis2SetupCopy';
import { ShellLink } from '../../ShellLink';
import { BetaAlert, BetaAlertCancelButton } from '../BetaDialogs';
import { ExternalIcon, LockIcon } from '../BetaIcons';

const WMO_WIS_URL = 'https://wmo.int/activities/wmo-information-system-wis';

const LINKS: readonly { id: string; href: string; text: string; sub: string }[] = [
  { id: 'wmo', href: WMO_WIS_URL, text: WIS2_TEXT.link1, sub: WIS2_TEXT.link1Sub },
  {
    id: 'community',
    href: 'https://community.wmo.int/activity-areas/wis',
    text: WIS2_TEXT.link2,
    sub: WIS2_TEXT.link2Sub,
  },
  {
    id: 'wis2box',
    href: 'https://docs.wis2box.wis.wmo.int/',
    text: WIS2_TEXT.link3,
    sub: WIS2_TEXT.link3Sub,
  },
];

const SIDE_PANEL = {
  padding: 'calc(16 * var(--px))',
  display: 'flex',
  flexDirection: 'column' as const,
  gap: 'calc(12 * var(--px))',
};

/**
 * "WIS2 on the WMO website" panel with the leave-site alert.
 *
 * @example
 * const _ = true;
 */
export function Wis2WebsitePanel() {
  const [leave, setLeave] = useState(false);
  return (
    <section
      aria-labelledby="wis2-web-h"
      className="bp-panel bp-edge bp-edge-info"
      style={SIDE_PANEL}
      data-testid="wis2-website-panel"
    >
      <h2 id="wis2-web-h" style={{ margin: 0, fontSize: '1rem', fontWeight: 600 }}>
        {WIS2_TEXT.sideHead}
      </h2>
      <p className="bp-fg-secondary" style={{ margin: 0 }}>
        {WIS2_TEXT.sideIntro}
      </p>
      <Button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setLeave(true)}
        data-testid="wis2-open-website"
      >
        {WIS2_TEXT.openWebsite} <ExternalIcon />
      </Button>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {LINKS.map((link) => (
          <li
            key={link.id}
            className="bp-rule-top"
            style={{ padding: 'calc(10 * var(--px)) 0' }}
          >
            <a
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              data-testid={`wis2-link-${link.id}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 'calc(6 * var(--px))',
                fontWeight: 600,
              }}
            >
              {link.text} <ExternalIcon />
            </a>
            <span className="bp-small" style={{ display: 'block' }}>
              {link.sub}
            </span>
          </li>
        ))}
      </ul>
      <p className="bp-small" style={{ margin: 0 }}>
        {WIS2_TEXT.linksNote}
      </p>
      <BetaAlert
        open={leave}
        onClose={() => setLeave(false)}
        narrow
        title={WIS2_TEXT.leaveTitle}
        testId="wis2-leave-dialog"
        description={
          <>
            {WIS2_TEXT.leaveBefore}
            <span className="bp-mono">{WIS2_TEXT.leaveHost}</span>
            {WIS2_TEXT.leaveAfter}
          </>
        }
        actions={
          <>
            <BetaAlertCancelButton testId="wis2-leave-stay">
              {WIS2_TEXT.stay}
            </BetaAlertCancelButton>
            <Button asChild>
              <a
                href={WMO_WIS_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setLeave(false)}
                data-testid="wis2-leave-continue"
              >
                {WIS2_TEXT.continue} <ExternalIcon />
              </a>
            </Button>
          </>
        }
      />
    </section>
  );
}

/**
 * Props for {@link Wis2SavePanel}.
 * @example
 * const _ = true;
 */
export interface Wis2SavePanelProps {
  /** Whether there are changes to save. */
  changed: boolean;
  /** Whether a save is running. */
  saving: boolean;
  /** Whether the last save worked. */
  justSaved: boolean;
  /** Save error text. */
  error?: string;
  /** HH:MM of the last save. */
  time?: string;
  /** Save. */
  onSave: () => void;
  /** Open a page. */
  onNavigate: (view: AppView) => void;
}

/**
 * Save panel: the Save button, the last save time and the Dissemination link.
 *
 * @param props - Save state and handlers
 * @example
 * const _ = true;
 */
export function Wis2SavePanel({
  changed,
  saving,
  justSaved,
  error,
  time,
  onSave,
  onNavigate,
}: Wis2SavePanelProps) {
  let status: string = WIS2_TEXT.notSaved;
  if (time) {
    status = wis2Fill(justSaved ? WIS2_TEXT.saved : WIS2_TEXT.lastSaved, { time });
  }
  return (
    <section
      aria-label={WIS2_TEXT.save}
      className="bp-panel bp-edge bp-edge-neutral"
      style={{ ...SIDE_PANEL, gap: 'calc(10 * var(--px))' }}
      data-testid="wis2-save-panel"
    >
      <div
        className="bp-actions"
        style={{ gap: 'calc(8 * var(--px)) calc(12 * var(--px))' }}
      >
        <Button
          type="button"
          disabled={!changed || saving}
          onClick={onSave}
          data-testid="wis2-save"
        >
          {saving ? WIS2_TEXT.saving : WIS2_TEXT.save}
        </Button>
        <span className="bp-small" role="status" data-testid="wis2-save-status">
          {status}
        </span>
      </div>
      {error ? (
        <p
          className="bp-err"
          role="alert"
          style={{ margin: 0 }}
          data-testid="wis2-save-error"
        >
          {error}
        </p>
      ) : null}
      <p className="bp-small" style={{ margin: 0 }}>
        {WIS2_TEXT.publishBefore}
        <ShellLink
          view="dissemination"
          onNavigate={onNavigate}
          data-testid="wis2-dissemination-link"
        >
          {WIS2_TEXT.publishLink}
        </ShellLink>
        {WIS2_TEXT.publishAfter}
      </p>
    </section>
  );
}

const LOCKED_ROWS = [
  WIS2_TEXT.lockedStep1,
  WIS2_TEXT.lockedStep2,
  WIS2_TEXT.lockedStep3,
];

/**
 * Signed-out panel, drawn as the Dissemination locked panel.
 *
 * @param props.onNavigate - Open a page
 * @example
 * const _ = true;
 */
export function Wis2LockedPanel({
  onNavigate,
}: {
  onNavigate: (view: AppView) => void;
}) {
  return (
    <section
      aria-labelledby="wis2-locked-h"
      className="bp-panel bp-edge bp-edge-selected"
      data-testid="wis2-locked"
    >
      <div className="bp-verdict">
        <LockIcon />
        <div className="bp-verdict__text">
          <h2 id="wis2-locked-h" className="bp-verdict__head">
            {WIS2_TEXT.lockedHead}
          </h2>
          <p className="bp-fg-secondary" style={{ margin: 'calc(4 * var(--px)) 0 0' }}>
            {WIS2_TEXT.lockedSub}
          </p>
        </div>
        <div className="bp-actions">
          <Button asChild variant="outline">
            <ShellLink
              view="register"
              onNavigate={onNavigate}
              data-testid="wis2-register"
            >
              {WIS2_TEXT.register}
            </ShellLink>
          </Button>
          <Button asChild>
            <ShellLink view="login" onNavigate={onNavigate} data-testid="wis2-sign-in">
              {WIS2_TEXT.signIn}
            </ShellLink>
          </Button>
        </div>
      </div>
      {LOCKED_ROWS.map((row, index) => (
        <div
          key={row}
          className="bp-rule-top bp-fg-muted"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'calc(12 * var(--px))',
            minHeight: 'calc(52 * var(--px))',
            padding: '0 calc(16 * var(--px))',
          }}
        >
          <span
            className="bp-tag bp-tone-neutral"
            style={{ width: 'calc(40 * var(--px))', color: 'var(--muted-foreground)' }}
          >
            {index + 1}
          </span>
          <span className="bp-grow" style={{ minWidth: 0 }}>
            {row}
          </span>
          <span className="bp-small">{WIS2_TEXT.needsSignIn}</span>
        </div>
      ))}
    </section>
  );
}
