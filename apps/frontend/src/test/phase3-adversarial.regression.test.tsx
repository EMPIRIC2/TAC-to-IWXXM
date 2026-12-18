/**
 * Regression tests for the phase 3 adversarial findings (UI pass and API
 * pass, client side). Each test names its finding.
 * [Corpus: fr FR-098 FR-099 FR-100] [Corpus: tests TC-UIR3-001 TC-UIR3-003]
 */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ConsentBanner } from '@/app/components/ConsentBanner';
import { ConversionStepsField } from '@/app/components/ConversionStepsField';
import { PreferencesPage } from '@/app/components/PreferencesPage';
import { Button } from '@/app/components/ui/button';
import * as api from '@/utils/api';
import { initialsFor } from '@/utils/accountApi';
import {
  readAppPreferences,
  writeAppPreferences,
  defaultAppPreferences,
} from '@/utils/appPreferences';
import { getAccessToken } from '@/utils/authService';
import { forgetConsent, readConsent, storeConsent } from '@/utils/consent';
import { reconcileConsent, sendInOrder } from '@/utils/consentActions';
import {
  persistConversionSteps,
  readConversionSteps,
  resetConversionSteps,
  stepsAfterChange,
} from '@/utils/conversionSteps';
import { writeDisplayPreferences } from '@/utils/displayPreferences';
import { SESSION_MARK_KEY, SESSION_ONLY_KEY } from '@/utils/keepSignedIn';
import { clearLocalData } from '@/utils/localData';
import * as store from '@/utils/localWorkSessionStore';
import * as privacyApi from '@/utils/privacyApi';
import { dropUnknownStoredTheme } from '@/utils/storedTheme';

const themeMock = vi.hoisted(() => ({
  theme: 'system' as string | undefined,
  setTheme: vi.fn(),
}));
vi.mock('next-themes', () => ({
  useTheme: () => ({ theme: themeMock.theme, setTheme: themeMock.setTheme }),
}));

describe('phase 3 adversarial regressions', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    forgetConsent();
    themeMock.theme = 'system';
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('UI-F1: a blocked store gives no sign-in instead of crashing', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    expect(getAccessToken()).toBeNull();
  });

  it('UI-F2: Button forwards its ref, so dialogs can move focus to it', () => {
    const ref = createRef<HTMLButtonElement>();
    render(<Button ref={ref}>Go</Button>);
    expect(ref.current).toBeInstanceOf(HTMLButtonElement);
  });

  it('UI-F3: consent posts go in order and a missed choice is sent again', async () => {
    const order: string[] = [];
    let release: (() => void) | null = null;
    const first = sendInOrder(
      () =>
        new Promise<void>((resolve) => {
          release = () => {
            order.push('a');
            resolve();
          };
        }),
    );
    const second = sendInOrder(async () => {
      order.push('b');
    });
    const third = sendInOrder(() => Promise.reject(new Error('429')));
    await vi.waitFor(() => expect(release).not.toBeNull());
    release!();
    expect(await first).toBe(true);
    expect(await second).toBe(true);
    expect(await third).toBe(false);
    expect(order).toEqual(['a', 'b']);

    const post = vi
      .spyOn(privacyApi, 'postConsent')
      .mockResolvedValue({} as privacyApi.ApiConsent);
    const get = vi.spyOn(privacyApi, 'getServerConsent');
    expect(await reconcileConsent()).toBe(true);
    expect(get).not.toHaveBeenCalled();
    storeConsent({ analytics: false, errorReports: false, source: 'privacy_page' });
    get.mockResolvedValueOnce({
      analytics: true,
      error_reports: false,
    } as privacyApi.ApiConsent);
    expect(await reconcileConsent()).toBe(true);
    expect(post).toHaveBeenLastCalledWith(
      expect.any(String),
      expect.objectContaining({ analytics: false, source: 'privacy_page' }),
    );
    get.mockResolvedValueOnce({
      analytics: false,
      error_reports: false,
    } as privacyApi.ApiConsent);
    post.mockClear();
    expect(await reconcileConsent()).toBe(true);
    expect(post).not.toHaveBeenCalled();
    storeConsent({ analytics: true, errorReports: true, source: 'banner' });
    get.mockResolvedValueOnce(null);
    expect(await reconcileConsent()).toBe(true);
    expect(post).toHaveBeenLastCalledWith(
      expect.any(String),
      expect.objectContaining({ analytics: true, source: 'banner' }),
    );
    get.mockRejectedValueOnce(new privacyApi.PrivacyApiError('down', 0));
    expect(await reconcileConsent()).toBe(false);
  });

  it('UI-F3: the server copy is read with a 404 meaning none, and other errors thrown', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 404 }));
    expect(await privacyApi.getServerConsent('c')).toBeNull();
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ analytics: true }), { status: 200 }),
    );
    expect(await privacyApi.getServerConsent('c')).toMatchObject({ analytics: true });
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 503 }));
    await expect(privacyApi.getServerConsent('c')).rejects.toMatchObject({
      status: 503,
    });
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 201 }));
    await privacyApi.postConsent('c', {
      analytics: false,
      errorReports: false,
      source: 'banner',
      dnt: false,
    });
    expect((fetchMock.mock.calls[3] as [string, RequestInit])[1].keepalive).toBe(true);
    vi.unstubAllGlobals();
  });

  it('UI-F4: clearing local data keeps session-only sign-in and withdraws consent first', async () => {
    vi.spyOn(store, 'clearLocalWorkSessions').mockResolvedValue();
    const post = vi
      .spyOn(privacyApi, 'postConsent')
      .mockResolvedValue({} as privacyApi.ApiConsent);
    localStorage.setItem(SESSION_ONLY_KEY, '1');
    sessionStorage.setItem(SESSION_MARK_KEY, '1');
    sessionStorage.setItem('other', 'x');
    storeConsent({ analytics: true, errorReports: false, source: 'banner' });
    await clearLocalData();
    expect(localStorage.getItem(SESSION_ONLY_KEY)).toBe('1');
    expect(sessionStorage.getItem(SESSION_MARK_KEY)).toBe('1');
    expect(sessionStorage.getItem('other')).toBeNull();
    expect(post).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ analytics: false, errorReports: false }),
    );
    post.mockClear();
    storeConsent({ analytics: false, errorReports: false, source: 'banner' });
    await clearLocalData();
    expect(post).not.toHaveBeenCalled();
  });

  it('UI-F7: Preferences follows a theme set elsewhere while nothing is unsaved', async () => {
    const { rerender } = render(
      <PreferencesPage onOpenCatalog={vi.fn()} onNavigate={vi.fn()} signedIn={false} />,
    );
    themeMock.theme = 'dark';
    rerender(
      <PreferencesPage onOpenCatalog={vi.fn()} onNavigate={vi.fn()} signedIn={false} />,
    );
    await waitFor(() => expect(screen.getByText('Theme: dark.')).toBeInTheDocument());
    act(() => {
      writeDisplayPreferences({ colourVision: 'by' });
    });
    expect(
      await screen.findByText('Blue-yellow safe colours. Standard text.'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('prefs-dirty')).toHaveTextContent('No unsaved changes');
  });

  it('UI-F8: a stored theme that is not a theme is removed', () => {
    expect(dropUnknownStoredTheme()).toBe(false);
    localStorage.setItem('theme', 'hcd');
    expect(dropUnknownStoredTheme()).toBe(false);
    localStorage.setItem('theme', 'a b');
    expect(dropUnknownStoredTheme()).toBe(true);
    expect(localStorage.getItem('theme')).toBeNull();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(dropUnknownStoredTheme()).toBe(false);
  });

  it('UI-F9: Choose moves focus to the first choice and the answer focuses the status line', async () => {
    vi.spyOn(privacyApi, 'postConsent').mockResolvedValue({} as privacyApi.ApiConsent);
    vi.spyOn(privacyApi, 'getServerConsent').mockResolvedValue(null);
    const user = userEvent.setup();
    render(<ConsentBanner activeView="converter" onNavigate={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Choose' })).not.toHaveAttribute(
      'aria-expanded',
    );
    await user.click(screen.getByRole('button', { name: 'Choose' }));
    expect(screen.getByTestId('consent-usage')).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Reject all' }));
    expect(screen.getByTestId('consent-done')).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });

  it('UI-F5: the page reserves the banner height while the banner shows', () => {
    vi.spyOn(privacyApi, 'getServerConsent').mockResolvedValue(null);
    let callback: () => void = () => undefined;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: () => void) {
          callback = cb;
        }
        observe() {}
        disconnect() {}
      },
    );
    const { unmount } = render(
      <ConsentBanner activeView="converter" onNavigate={vi.fn()} />,
    );
    act(() => callback());
    expect(document.body.style.getPropertyValue('--consent-height')).toMatch(/px$/);
    unmount();
    expect(document.body.style.getPropertyValue('--consent-height')).toBe('');
    vi.unstubAllGlobals();
  });

  it('UI-F14: initials keep whole characters', () => {
    expect(initialsFor('👩‍🚀 Ana', '')).toBe('👩A');
    expect(initialsFor('😀', '')).toBe('😀');
  });

  it('E2E-bug-2: conversion steps are reachable on Preferences and apply at once', async () => {
    vi.spyOn(api, 'fetchSelectionOptions').mockResolvedValue({
      kind: 'x',
      options: [],
    } as never);
    const user = userEvent.setup();
    const onOpenCatalog = vi.fn();
    render(<ConversionStepsField onOpenCatalog={onOpenCatalog} />);
    expect(screen.getByTestId('preferences-conversion-steps')).toBeInTheDocument();
    expect(screen.getByTestId('library-pickers-bar')).toBeInTheDocument();
    await user.click(screen.getByTestId('reset-wmo-library-defaults'));
    expect(screen.getByRole('status')).toHaveTextContent('back to the WMO defaults');
    const steps = readConversionSteps();
    const next = stepsAfterChange(
      { ...steps.libraryIds, disseminationLibraryId: '' },
      steps.profile,
    );
    expect(next.libraryIds.disseminationLibraryId).not.toBe('');
    persistConversionSteps(next);
    expect(
      JSON.parse(localStorage.getItem('metar_converter_preferences') as string),
    ).toMatchObject({ profile: next.profile });
    localStorage.setItem('metar_converter_preferences', '{bad');
    persistConversionSteps(next);
    expect(
      JSON.parse(localStorage.getItem('metar_converter_preferences') as string),
    ).toMatchObject({ profile: next.profile });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => persistConversionSteps(next)).not.toThrow();
    expect(resetConversionSteps().profile).toBeTruthy();
  });

  it('E2E-bug-3: glossary tips and live checks are preferences again', () => {
    localStorage.setItem(
      'metar_converter_preferences',
      JSON.stringify({ glossaryHoverEnabled: false }),
    );
    localStorage.setItem(
      'tac_live_workbench_preferences',
      JSON.stringify({ liveValidation: false, liveIwxxm: false }),
    );
    expect(readAppPreferences()).toMatchObject({
      glossaryTips: false,
      liveValidation: false,
      liveIwxxm: false,
    });
    writeAppPreferences({
      ...defaultAppPreferences(),
      glossaryTips: true,
      liveValidation: false,
      liveIwxxm: true,
    });
    expect(readAppPreferences()).toMatchObject({
      glossaryTips: true,
      liveValidation: false,
      liveIwxxm: false,
    });
    expect(
      JSON.parse(localStorage.getItem('tac_live_workbench_preferences') as string),
    ).toEqual({ liveValidation: false, liveIwxxm: false });
  });

  it('E2E-bug-3: the Converting and Accessibility sections show the restored controls', async () => {
    vi.spyOn(api, 'fetchSelectionOptions').mockResolvedValue({
      kind: 'x',
      options: [],
    } as never);
    const user = userEvent.setup();
    render(
      <PreferencesPage onOpenCatalog={vi.fn()} onNavigate={vi.fn()} signedIn={false} />,
    );
    await user.click(screen.getByTestId('pref-glossary-tips'));
    const converting = screen.getByTestId('prefs-section-c');
    await user.click(within(converting).getAllByRole('button')[0]!);
    await user.click(screen.getByTestId('live-iwxxm-toggle'));
    await user.click(screen.getByTestId('live-validation-toggle'));
    expect(screen.getByTestId('live-iwxxm-toggle')).not.toBeChecked();
    await user.click(screen.getByTestId('live-iwxxm-toggle'));
    expect(screen.getByTestId('live-validation-toggle')).toBeChecked();
    await user.click(screen.getByTestId('live-iwxxm-toggle'));
    expect(screen.getByTestId('live-validation-toggle')).toBeChecked();
    await user.click(screen.getByTestId('live-validation-toggle'));
    await user.click(screen.getByTestId('live-validation-toggle'));
    expect(screen.getByTestId('live-iwxxm-toggle')).not.toBeChecked();
    await user.click(
      within(converting).getByText('Conversion steps', { selector: 'summary' }),
    );
    expect(screen.getByTestId('preferences-conversion-steps')).toBeVisible();
    await user.click(screen.getByTestId('prefs-save'));
    await waitFor(() => expect(readAppPreferences().glossaryTips).toBe(false));
  });

  it('UI-F11: Rule catalogs announces how many rules match', async () => {
    const { RulesCatalogPage } = await import('@/app/components/RulesCatalogPage');
    vi.spyOn(api, 'fetchLintIssueCatalog').mockResolvedValue({
      issues: [{ code: 'A', severity: 'error', message_template: 'A.' }],
    } as never);
    render(<RulesCatalogPage onNavigate={vi.fn()} />);
    await waitFor(() =>
      expect(screen.getByTestId('rules-count')).toHaveTextContent('1 rules match.'),
    );
    expect(readConsent()).toBeNull();
  });
});

describe('phase 3 adversarial regressions, round 2', () => {
  afterEach(() => vi.restoreAllMocks());

  it('E2E-KB-005: a confirm dialog gives focus back to what opened it', async () => {
    const { ConfirmDialog } = await import('@/app/components/page/ConfirmDialog');
    const user = userEvent.setup();
    const Harness = () => {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Open it
          </button>
          <ConfirmDialog
            open={open}
            onOpenChange={setOpen}
            testId="d"
            title="Sure?"
            body="Gone."
            confirmLabel="Do it"
            onConfirm={() => setOpen(false)}
          />
        </>
      );
    };
    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Open it' });
    await user.click(trigger);
    await waitFor(() =>
      expect(screen.getByRole('alertdialog')).toContainElement(
        document.activeElement as HTMLElement,
      ),
    );
    await user.keyboard('{Escape}');
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('UI-F1: privacy preferences survive a store that throws on access', async () => {
    const pp = await import('@/utils/privacyPreferences');
    const original = Object.getOwnPropertyDescriptor(window, 'localStorage')!;
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
    try {
      expect(pp.loadPrivacyPreferences().workHistoryLocal).toBe(true);
      expect(() => pp.acknowledgeSiteTerms()).not.toThrow();
      expect(() => pp.clearPrivacyPreferences()).not.toThrow();
    } finally {
      Object.defineProperty(window, 'localStorage', original);
    }
  });
});
