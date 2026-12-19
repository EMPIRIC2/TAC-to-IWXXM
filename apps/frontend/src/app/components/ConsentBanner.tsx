/**
 * First-visit consent banner, fixed to the bottom of the window.
 *
 * Asks once: No thanks, Allow analytics, or Choose. Choose shows Essential
 * (always on), Usage analytics and Error reports with Reject all and Save my
 * choice. After a choice a dark line confirms it and links to Privacy.
 * Also counts page views when analytics is allowed, and re-sends a choice
 * the server missed.
 * [Corpus: fr FR-100] [Corpus: ui-style §Consent banner]
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { useConsent } from '@/hooks/useConsent';
import { pathForView, type AppView } from '@/utils/appRoutes';
import {
  consentNeedsAsking,
  consentResultText,
  doNotTrackSignal,
} from '@/utils/consent';
import { chooseConsent, reconcileConsent } from '@/utils/consentActions';
import { CONSENT_COPY } from '@/utils/privacyPageCopy';
import { installErrorReporting, trackUsage } from '@/utils/usageAnalytics';
import { ShellLink } from './ShellLink';
import { Button } from './ui/button';

/**
 * Props for {@link ConsentBanner}.
 * @example
 * const _ = true;
 */
export interface ConsentBannerProps {
  /** Page that is open (for page views). */
  activeView: AppView;
  /** Open a page without a reload. */
  onNavigate: (view: AppView) => void;
}

/**
 * Count a page view each time the page changes, when allowed.
 */
function usePageViews(activeView: AppView, allowed: boolean): void {
  const last = useRef<AppView | null>(null);
  useEffect(() => {
    if (!allowed || last.current === activeView) {
      return;
    }
    last.current = activeView;
    trackUsage('page_view', pathForView(activeView) as string);
  }, [activeView, allowed]);
}

/**
 * Choose step: three categories and two buttons.
 */
function ChooseStep({
  onDone,
}: {
  onDone: (analytics: boolean, errors: boolean) => void;
}) {
  const [usage, setUsage] = useState(false);
  const [errors, setErrors] = useState(false);
  const first = useRef<HTMLInputElement>(null);
  // The Choose button goes away: move focus to the first choice.
  useEffect(() => first.current?.focus(), []);
  return (
    <div className="pg-consent-choose" data-testid="consent-choose">
      <label className="pg-consent-item" style={{ cursor: 'default' }}>
        <input type="checkbox" checked disabled />
        <span>
          <span style={{ fontWeight: 600 }}>{CONSENT_COPY.essential}</span> ·{' '}
          {CONSENT_COPY.essentialOn}
          <span className="pg-hint">{CONSENT_COPY.essentialHint}</span>
        </span>
      </label>
      <label className="pg-consent-item">
        <input
          type="checkbox"
          ref={first}
          checked={usage}
          data-testid="consent-usage"
          onChange={() => setUsage(!usage)}
        />
        <span>
          <span style={{ fontWeight: 600 }}>{CONSENT_COPY.usage}</span>
          <span className="pg-hint">{CONSENT_COPY.usageHint}</span>
        </span>
      </label>
      <label className="pg-consent-item">
        <input
          type="checkbox"
          checked={errors}
          data-testid="consent-errors"
          onChange={() => setErrors(!errors)}
        />
        <span>
          <span style={{ fontWeight: 600 }}>{CONSENT_COPY.errors}</span>
          <span className="pg-hint">{CONSENT_COPY.errorsHint}</span>
        </span>
      </label>
      <div className="pg-consent-actions">
        <Button type="button" variant="outline" onClick={() => onDone(false, false)}>
          {CONSENT_COPY.rejectAll}
        </Button>
        <Button type="button" variant="outline" onClick={() => onDone(usage, errors)}>
          {CONSENT_COPY.save}
        </Button>
      </div>
    </div>
  );
}

/**
 * Consent banner and page-view counting.
 *
 * @param props.activeView - Page that is open
 * @param props.onNavigate - Open a page without a reload
 * @example
 * const _ = true;
 */
export function ConsentBanner({ activeView, onNavigate }: ConsentBannerProps) {
  const record = useConsent();
  const [mode, setMode] = useState<'ask' | 'choose'>('ask');
  const [result, setResult] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const done = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  // The page ends above the banner, whatever height the banner wraps to.
  useEffect(() => {
    const node = root.current;
    if (!node) {
      return undefined;
    }
    const observer = new ResizeObserver(() =>
      document.body.style.setProperty(
        '--consent-height',
        `${node.offsetHeight + 16}px`,
      ),
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
      document.body.style.removeProperty('--consent-height');
    };
  });
  usePageViews(activeView, record?.analytics === true);
  useEffect(() => installErrorReporting(), []);
  // A choice that never reached the server (closed page, rate limit) is sent again.
  useEffect(() => {
    void reconcileConsent();
  }, []);
  // The answer buttons go away: move focus to the confirmation line.
  useEffect(() => done.current?.focus(), [result]);

  const finish = (analytics: boolean, errors: boolean) => {
    setResult(consentResultText(analytics, errors));
    void chooseConsent(analytics, errors, 'banner');
  };

  // The page is a size container, which would pin a fixed child to the page
  // instead of the window, so the banner renders into <body>.
  const portal = (node: ReactNode) => createPortal(node, document.body);
  if (gone) {
    return null;
  }
  if (result !== null) {
    return portal(
      <div className="pg-consent" ref={root}>
        <div
          ref={done}
          tabIndex={-1}
          className="pg-consent-done"
          role="status"
          data-testid="consent-done"
        >
          <span>{result}</span>
          <ShellLink view="privacy" onNavigate={onNavigate}>
            {CONSENT_COPY.change}
          </ShellLink>
          <button
            type="button"
            className="pg-consent-close"
            onClick={() => setGone(true)}
          >
            {CONSENT_COPY.close}
          </button>
        </div>
      </div>,
    );
  }
  if (!consentNeedsAsking(record, new Date(), doNotTrackSignal())) {
    return null;
  }
  return portal(
    <div className="pg-consent" ref={root}>
      <section
        className="pg-consent-box"
        role="region"
        aria-labelledby="consent-heading"
        data-testid="consent-banner"
      >
        <div className="pg-consent-row">
          <div style={{ flex: '1 1 calc(420 * var(--px))', minWidth: 0 }}>
            <h2 id="consent-heading" className="pg-h2-cat">
              {CONSENT_COPY.heading}
            </h2>
            <p className="pg-secondary" style={{ margin: 'calc(4 * var(--px)) 0 0' }}>
              {CONSENT_COPY.body}{' '}
              <ShellLink view="privacy" onNavigate={onNavigate}>
                {CONSENT_COPY.details}
              </ShellLink>
            </p>
          </div>
          {mode === 'ask' ? (
            <div
              style={{ display: 'flex', flexWrap: 'wrap', gap: 'calc(8 * var(--px))' }}
            >
              <Button
                type="button"
                variant="outline"
                onClick={() => finish(false, false)}
              >
                {CONSENT_COPY.noThanks}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => finish(true, false)}
              >
                {CONSENT_COPY.allow}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="border-transparent"
                onClick={() => setMode('choose')}
              >
                {CONSENT_COPY.choose}
              </Button>
            </div>
          ) : null}
        </div>
        {mode === 'choose' ? <ChooseStep onDone={finish} /> : null}
      </section>
    </div>,
  );
}
