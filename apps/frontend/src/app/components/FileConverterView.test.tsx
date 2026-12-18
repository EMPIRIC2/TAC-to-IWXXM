/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * FileConverterView: profile radios and profile reset.
 * Children and dialogs are stubbed so only the view's own handlers run.
 * FR-052..056 / DI-008: dissemination drawer unmounted.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { FileConverterView } from './FileConverterView';
import { initialConversionParams } from '@/utils/fileConverterParams';
import { libraryResetForProfile } from '@/utils/profileLibraryReset';

vi.mock('/utils/supabase/logout', () => ({
  signOutWithScope: vi.fn().mockResolvedValue(true),
}));

vi.mock('./FileConverterHeader', () => ({ FileConverterHeader: () => null }));
vi.mock('./FileConverterIntro', () => ({ FileConverterIntro: () => null }));
vi.mock('./FileConverterGuestNotice', () => ({ FileConverterGuestNotice: () => null }));
vi.mock('./FileConverterActionStrip', () => ({ FileConverterActionStrip: () => null }));
vi.mock('./FileConverterDropZone', () => ({ FileConverterDropZone: () => null }));
vi.mock('./FileConverterFilename', () => ({ FileConverterFilename: () => null }));
vi.mock('./FileConverterBody', () => ({ FileConverterBody: () => null }));
vi.mock('./FileConverterChromeToolbar', () => ({
  FileConverterChromeToolbar: () => null,
}));
vi.mock('./FileConverterIwxxmPane', () => ({ FileConverterIwxxmPane: () => null }));
vi.mock('./FileConverterDecodePane', () => ({ FileConverterDecodePane: () => null }));
vi.mock('./FileConverterConsolePanel', () => ({
  FileConverterConsolePanel: () => null,
}));
vi.mock('./FileConverterDownloads', () => ({ FileConverterDownloads: () => null }));
vi.mock('./FileConverterQueue', () => ({ FileConverterQueue: () => null }));
vi.mock('./FileConverterRecentAside', () => ({ FileConverterRecentAside: () => null }));
vi.mock('./OperatorFooter', () => ({
  OperatorFooter: (props: { onOpenPrivacy: () => void; onOpenTerms: () => void }) => (
    <div>
      <button
        type="button"
        data-testid="mock-footer-privacy"
        onClick={props.onOpenPrivacy}
      >
        Privacy
      </button>
      <button type="button" data-testid="mock-footer-terms" onClick={props.onOpenTerms}>
        Terms
      </button>
    </div>
  ),
}));
vi.mock('./SiteTermsDialog', () => ({
  SiteTermsDialog: (props: { isOpen: boolean; onClose: () => void }) =>
    props.isOpen ? (
      <button type="button" data-testid="mock-terms-close" onClick={props.onClose}>
        Close
      </button>
    ) : null,
}));
vi.mock('./ConvertResultsDrawer', () => ({ ConvertResultsDrawer: () => null }));
vi.mock('./ConvertProfileDrawer', () => ({
  ConvertProfileDrawer: ({ nationalSection, onApply, onReset }: any) => (
    <div data-testid="profile-drawer-mock">
      {nationalSection}
      <button type="button" onClick={onApply}>
        apply-profile
      </button>
      <button type="button" onClick={onReset}>
        reset-profile
      </button>
    </div>
  ),
}));

/**
 *
 */
function buildProps(overrides: Record<string, unknown> = {}) {
  return {
    liveLayout: undefined,
    showGuestLossNotice: false,
    showPrivacyNotice: false,
    setShowPrivacyNotice: vi.fn(),
    setIsPrivacySettingsOpen: vi.fn(),
    setIsSiteTermsOpen: vi.fn(),
    onLoadWorkSession: undefined,
    isDisseminationOpen: false,
    handleDisseminationOpenChange: vi.fn(),
    convertedContent: '',
    convertedFiles: [],
    conversionParams: initialConversionParams(),
    packagingExchangeProfile: null,
    setPackagingExchangeProfile: vi.fn(),
    setConversionParams: vi.fn(),
    isPreferencesDialogOpen: false,
    setIsPreferencesDialogOpen: vi.fn(),
    isPrivacySettingsOpen: false,
    isSiteTermsOpen: false,
    userEmail: 'op@example.test',
    accessToken: '',
    manualInput: '',
    helpChecklistOpen: false,
    setHelpChecklistOpen: vi.fn(),
    profileDrawerOpen: true,
    setProfileDrawerOpen: vi.fn(),
    isReadOnly: false,
    conversionStatus: { type: 'idle' },
    recentWorkCollapsed: false,
    resultsDrawerOpen: false,
    setResultsDrawerOpen: vi.fn(),
    resultsTab: 'iwxxm',
    setResultsTab: vi.fn(),
    updateLiveLayout: vi.fn(),
    handlePreferencesSaved: vi.fn(),
    ...overrides,
  };
}

/** Run the functional updater passed to a ``setConversionParams`` spy. */
function applyUpdater(spy: ReturnType<typeof vi.fn>, prev: unknown, call = 0) {
  const updater = spy.mock.calls[call]![0] as (p: unknown) => unknown;
  return updater(prev);
}

describe('FileConverterView', () => {
  afterEach(() => {
    cleanup();
  });

  it('does not mount a dissemination drawer (DI-008)', () => {
    render(<FileConverterView {...(buildProps() as any)} />);
    expect(screen.queryByTestId('dissemination-drawer')).not.toBeInTheDocument();
    expect(screen.queryByTestId('dissemination-drawer-mock')).not.toBeInTheDocument();
  });

  it('suppresses Convert-local header when shared brand banner owns chrome', () => {
    render(
      <FileConverterView {...(buildProps({ suppressBrandBanner: true }) as any)} />,
    );
    const frame = screen.getByTestId('workbench-frame');
    expect(frame).toBeInTheDocument();
    // Inside the app shell the shell owns the padding and background.
    expect(frame.className).not.toMatch(/(^|\s)px-4(\s|$)/);
  });

  it('keeps its own padding when it runs without the app shell', () => {
    render(<FileConverterView {...(buildProps() as any)} />);
    expect(screen.getByTestId('workbench-frame').className).toMatch(/(^|\s)px-4(\s|$)/);
  });

  it('applies the national profile radio selection', () => {
    const props = buildProps({
      conversionParams: { ...initialConversionParams(), profile: 'annex3' },
    });
    render(<FileConverterView {...(props as any)} />);
    const radio = screen.getByRole('radio');
    expect(radio).not.toBeChecked();
    fireEvent.click(radio);
    const next = applyUpdater(props.setConversionParams, props.conversionParams) as any;
    expect(next.profile).toBe('ICAO_2025');
    expect(next.reportVariant).toBe('');
    expect(next.conversionLibraryId).toBe(
      libraryResetForProfile('ICAO_2025').libraryIds.conversionLibraryId,
    );
  });

  it('resets the profile to ICAO_2025 from the profile drawer', () => {
    const props = buildProps();
    render(<FileConverterView {...(props as any)} />);
    fireEvent.click(screen.getByText('reset-profile'));
    const next = applyUpdater(props.setConversionParams, props.conversionParams) as any;
    expect(next.profile).toBe('ICAO_2025');
  });

  it('opens help and dismisses convert step prompts', () => {
    localStorage.removeItem('tac-iwxxm.convert.step-prompts.dismissed');
    window.history.replaceState({}, '', '/');
    render(<FileConverterView {...(buildProps({ inputMode: 'tac' }) as any)} />);
    expect(screen.getByTestId('convert-step-prompts')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('convert-step-prompts-help'));
    expect(window.location.pathname).toBe('/help');
    window.history.replaceState({}, '', '/');
    fireEvent.click(screen.getByTestId('convert-step-prompts-dismiss'));
    expect(screen.queryByTestId('convert-step-prompts')).not.toBeInTheDocument();
  });

  it('standalone footer opens the Privacy page path and the terms dialog', () => {
    window.history.replaceState({}, '', '/');
    const setIsSiteTermsOpen = vi.fn();
    const { rerender } = render(
      <FileConverterView
        {...(buildProps({ suppressBrandBanner: false, setIsSiteTermsOpen }) as any)}
      />,
    );
    fireEvent.click(screen.getByTestId('mock-footer-privacy'));
    expect(window.location.pathname).toBe('/privacy');
    fireEvent.click(screen.getByTestId('mock-footer-terms'));
    expect(setIsSiteTermsOpen).toHaveBeenCalledWith(true);
    rerender(
      <FileConverterView
        {...(buildProps({
          suppressBrandBanner: false,
          isSiteTermsOpen: true,
          setIsSiteTermsOpen,
        }) as any)}
      />,
    );
    fireEvent.click(screen.getByTestId('mock-terms-close'));
    expect(setIsSiteTermsOpen).toHaveBeenCalledWith(false);
    window.history.replaceState({}, '', '/');
  });
});
