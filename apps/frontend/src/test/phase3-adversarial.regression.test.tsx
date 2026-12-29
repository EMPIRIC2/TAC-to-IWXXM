/**
 * Regression tests for the phase 3 adversarial findings (UI pass and API
 * pass, client side). Each test names its finding.
 * [Corpus: fr FR-098 FR-099] [Corpus: tests TC-UIR3-003]
 */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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

  it('UI-F4: clearing local data keeps session-only sign-in', async () => {
    vi.spyOn(store, 'clearLocalWorkSessions').mockResolvedValue();
    localStorage.setItem(SESSION_ONLY_KEY, '1');
    sessionStorage.setItem(SESSION_MARK_KEY, '1');
    sessionStorage.setItem('other', 'x');
    await clearLocalData();
    expect(localStorage.getItem(SESSION_ONLY_KEY)).toBe('1');
    expect(sessionStorage.getItem(SESSION_MARK_KEY)).toBe('1');
    expect(sessionStorage.getItem('other')).toBeNull();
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
