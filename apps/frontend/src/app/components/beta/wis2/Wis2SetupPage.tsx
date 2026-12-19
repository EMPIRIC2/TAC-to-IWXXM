/**
 * WIS2 setup page (`/wis2-setup`, view `wis2`), drawn from the design
 * Wis2.dc.html: verdict, four step accordions, and side panels. The page
 * keeps the centre details, what to publish and the catalogue description.
 * It does not ask for WIS2 sign-in details and sends nothing to WIS2. WIS2 is
 * a supplementary channel; it does not replace IWXXM over AMHS.
 * [Corpus: ui-style] [Corpus: fr FR-097] [Corpus: api] [Corpus: dissemination-posture]
 */

import { useEffect, useRef, useState } from 'react';

import { Button } from '@/app/components/ui/button';
import type { AppView } from '@/utils/appRoutes';
import { BETA_LOADING_LABEL, BETA_RETRY_LABEL } from '@/utils/betaPagesCopy';
import type { Wis2Setup } from '@/utils/wis2SetupApi';
import { WIS2_TEXT } from '@/utils/wis2SetupCopy';
import {
  WIS2_FIELD_ID,
  WIS2_FIELD_ORDER,
  WIS2_FIELD_STEP,
  firstErrorField,
  isDraftChanged,
  validateDraft,
  type Wis2Draft,
  type Wis2Errors,
  type Wis2Field,
  type Wis2StepId,
} from '@/utils/wis2SetupForm';
import {
  defaultOpenStep,
  savedTime,
  stepViews,
  wis2Verdict,
} from '@/utils/wis2SetupSteps';
import { ShellLink } from '../../ShellLink';
import { BetaPageFrame, BetaPageHead, BetaVerdict } from '../BetaPrimitives';
import { Wis2CentreBody, Wis2ConnectionBody, Wis2Step } from './Wis2Fields';
import { Wis2CatalogueBody, Wis2PublishBody } from './Wis2PublishSteps';
import { Wis2LockedPanel, Wis2SavePanel, Wis2WebsitePanel } from './Wis2Side';
import { useWis2Setup, type Wis2SetupState } from './useWis2Setup';

type Navigate = (view: AppView, search?: string) => void;

/**
 * Props for {@link Wis2SetupPage}.
 * @example
 * const _ = true;
 */
export interface Wis2SetupPageProps {
  /** Open a page without a reload. */
  onNavigate: Navigate;
  /** Bearer token; undefined for a guest. */
  accessToken?: string;
}

/**
 * Keep only the errors of fields the operator has left or tried to save.
 *
 * @param errors - All errors
 * @param shown - Fields whose errors show
 * @returns Shown errors
 */
function shownErrors(errors: Wis2Errors, shown: ReadonlySet<Wis2Field>): Wis2Errors {
  const out: Wis2Errors = {};
  for (const field of WIS2_FIELD_ORDER) {
    if (shown.has(field) && errors[field]) {
      out[field] = errors[field];
    }
  }
  return out;
}

/** Controls that can take focus inside a step (disabled ones cannot). */
const FOCUSABLE = [
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'button:not([disabled])',
  'a[href]',
].join(', ');

/**
 * Focus the first control inside an open step, or the step's own heading
 * button when the step has none.
 *
 * @param id - Step id
 */
function focusFirstControl(id: Wis2StepId): void {
  const region = document.getElementById(`wis2-${id}-region`);
  const target =
    region?.querySelector<HTMLElement>(FOCUSABLE) ??
    document.getElementById(`wis2-${id}-btn`);
  target?.focus();
}

/**
 * Verdict panel and the supplementary-channel line.
 *
 * @param props.setup - Saved setup
 * @param props.onGo - Open a step
 */
function Wis2VerdictPanel({
  setup,
  onGo,
}: {
  setup: Wis2Setup;
  onGo: (id: Wis2StepId) => void;
}) {
  const verdict = wis2Verdict(setup);
  const warnings = setup.warnings.filter(
    (warning) => warning !== WIS2_TEXT.coreWarning,
  );
  return (
    <>
      <BetaVerdict
        tone="warn"
        headingId="wis2-verdict-h"
        live
        testId="wis2-verdict"
        head={verdict.head}
        sub={verdict.sub}
        action={
          <Button
            type="button"
            onClick={() => onGo(verdict.next)}
            data-testid="wis2-verdict-go"
          >
            {verdict.action}
          </Button>
        }
      />
      <p className="bp-small" style={{ margin: 0 }} data-testid="wis2-supplementary">
        {WIS2_TEXT.supplementary}
      </p>
      {warnings.map((warning) => (
        <p
          key={warning}
          className="bp-small bp-fg-warn"
          style={{ margin: 0 }}
          data-testid="wis2-warning"
        >
          <span aria-hidden="true">▲ </span>
          {warning}
        </p>
      ))}
    </>
  );
}

/**
 * Loaded page: verdict, steps and side panels.
 *
 * @param props.state - Load and save state
 * @param props.setup - Saved setup
 * @param props.saved - Draft of the saved setup
 * @param props.draft - Draft
 * @param props.onNavigate - Open a page
 */
function Wis2Ready({
  state,
  setup,
  saved,
  draft,
  onNavigate,
}: {
  state: Wis2SetupState;
  setup: Wis2Setup;
  saved: Wis2Draft;
  draft: Wis2Draft;
  onNavigate: Navigate;
}) {
  const [open, setOpen] = useState<Wis2StepId | null>(() => defaultOpenStep(setup));
  const [shown, setShown] = useState<ReadonlySet<Wis2Field>>(new Set());
  const focus = useRef<Wis2Field | null>(null);
  const goFocus = useRef<Wis2StepId | null>(null);
  const errors = validateDraft(draft);
  const visible = shownErrors(errors, shown);
  const views = stepViews(setup);

  useEffect(() => {
    // Focus the first invalid field once its step is open.
    if (focus.current) {
      (document.getElementById(WIS2_FIELD_ID[focus.current]) as HTMLElement).focus();
      focus.current = null;
    }
    // After "Go to step N", focus the first control of that step.
    if (goFocus.current) {
      focusFirstControl(goFocus.current);
      goFocus.current = null;
    }
  });
  const onGo = (id: Wis2StepId) => {
    if (open === id) {
      focusFirstControl(id);
      return;
    }
    setOpen(id);
    goFocus.current = id;
  };

  const onBlur = (field: Wis2Field) =>
    setShown((current) => new Set(current).add(field));
  const onSave = () => {
    const first = firstErrorField(errors);
    if (first) {
      setShown(new Set(WIS2_FIELD_ORDER));
      setOpen(WIS2_FIELD_STEP[first]);
      focus.current = first;
      return;
    }
    state.submit(draft);
  };
  const body = { draft, errors: visible, onChange: state.update, onBlur };
  const step = { open, onOpen: setOpen };

  return (
    <>
      <Wis2VerdictPanel setup={setup} onGo={onGo} />
      <div className="bp-cols">
        <div className="bp-maincol bp-stack">
          <Wis2Step id="s1" kicker={WIS2_TEXT.step1Kicker} view={views.s1} {...step}>
            <Wis2CentreBody {...body} />
          </Wis2Step>
          <Wis2Step id="s2" kicker={WIS2_TEXT.step2Kicker} view={views.s2} {...step}>
            <Wis2ConnectionBody />
          </Wis2Step>
          <Wis2Step id="s3" kicker={WIS2_TEXT.step3Kicker} view={views.s3} {...step}>
            <Wis2PublishBody {...body} setup={setup} />
          </Wis2Step>
          <Wis2Step id="s4" kicker={WIS2_TEXT.step4Kicker} view={views.s4} {...step}>
            <Wis2CatalogueBody {...body} />
          </Wis2Step>
        </div>
        <aside className="bp-side bp-stack" style={{ gap: 'calc(16 * var(--px))' }}>
          <Wis2WebsitePanel />
          <Wis2SavePanel
            changed={isDraftChanged(draft, saved)}
            saving={state.save.kind === 'saving'}
            justSaved={state.save.kind === 'saved'}
            error={state.save.kind === 'error' ? state.save.message : undefined}
            time={savedTime(setup.updated_at)}
            onSave={onSave}
            onNavigate={onNavigate}
          />
        </aside>
      </div>
    </>
  );
}

/**
 * Signed-in content: loading, load error, or the loaded page.
 *
 * @param props.token - Bearer token
 * @param props.onNavigate - Open a page
 */
function Wis2SignedIn({ token, onNavigate }: { token: string; onNavigate: Navigate }) {
  const state = useWis2Setup(token);
  const { load, draft } = state;
  if (load.phase === 'loading') {
    return (
      <p
        role="status"
        className="bp-fg-muted"
        style={{ margin: 0 }}
        data-testid="wis2-loading"
      >
        {BETA_LOADING_LABEL}
      </p>
    );
  }
  if (load.phase === 'error') {
    return (
      <section
        className="bp-panel bp-edge bp-edge-bad bp-bar"
        data-testid="wis2-load-error"
      >
        <p role="alert" className="bp-grow" style={{ margin: 0 }}>
          {load.message}
        </p>
        <Button
          type="button"
          variant="outline"
          onClick={state.retry}
          data-testid="wis2-retry"
        >
          {BETA_RETRY_LABEL}
        </Button>
      </section>
    );
  }
  return (
    <Wis2Ready
      state={state}
      setup={load.setup}
      saved={load.saved}
      draft={draft as Wis2Draft}
      onNavigate={onNavigate}
    />
  );
}

/**
 * WIS2 setup page.
 *
 * @param props.onNavigate - Open a page without a reload
 * @param props.accessToken - Bearer token; undefined for a guest
 * @example
 * const _ = true;
 */
export function Wis2SetupPage({ onNavigate, accessToken }: Wis2SetupPageProps) {
  return (
    <BetaPageFrame pageId="wis2">
      <BetaPageHead
        pageId="wis2"
        title={WIS2_TEXT.title}
        sub={WIS2_TEXT.sub}
        crumb={
          <p className="bp-small" style={{ margin: '0 0 calc(4 * var(--px))' }}>
            <ShellLink
              view="profile"
              onNavigate={onNavigate}
              data-testid="wis2-crumb-profile"
            >
              {WIS2_TEXT.crumbProfile}
            </ShellLink>{' '}
            <span aria-hidden="true">/</span> <span>{WIS2_TEXT.title}</span>
          </p>
        }
      />
      {accessToken ? (
        <Wis2SignedIn key={accessToken} token={accessToken} onNavigate={onNavigate} />
      ) : (
        <div className="bp-cols">
          <div className="bp-maincol bp-stack" style={{ gap: 'calc(16 * var(--px))' }}>
            <Wis2LockedPanel onNavigate={onNavigate} />
            <p
              className="bp-small"
              style={{ margin: 0 }}
              data-testid="wis2-supplementary"
            >
              {WIS2_TEXT.supplementary}
            </p>
          </div>
          <aside className="bp-side">
            <Wis2WebsitePanel />
          </aside>
        </div>
      )}
    </BetaPageFrame>
  );
}
