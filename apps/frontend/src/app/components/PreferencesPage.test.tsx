/**
 * Preferences page: every section and state of the design, the live
 * preview, Save, Reset, Beta and Dissemination, Your data, and account sync.
 * [Corpus: fr FR-099 FR-083] [Corpus: tech-spec TR-10] [Corpus: tests TC-UIR3-PREFS]
 */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { readAppPreferences } from '@/utils/appPreferences';
import { readDisplayPreferences } from '@/utils/displayPreferences';
import * as localData from '@/utils/localData';
import * as draftModule from '@/utils/preferencesDraft';
import { PREFS_OPEN_SECTION_KEY, previewSizes } from '@/utils/preferencesDraft';
import * as download from '@/utils/downloadJson';
import { PreferencesPage } from './PreferencesPage';

const themeMock = vi.hoisted(() => ({
  theme: 'system' as string | undefined,
  setTheme: vi.fn(),
}));
vi.mock('next-themes', () => ({
  useTheme: () => ({ theme: themeMock.theme, setTheme: themeMock.setTheme }),
}));

const onNavigate = vi.fn();
const renderPage = (props: Partial<Parameters<typeof PreferencesPage>[0]> = {}) =>
  render(
    <PreferencesPage
      onOpenCatalog={vi.fn()}
      onNavigate={onNavigate}
      signedIn={false}
      {...props}
    />,
  );

const section = (id: string) => screen.getByTestId(`prefs-section-${id}`);
const openSection = async (user: ReturnType<typeof userEvent.setup>, id: string) => {
  const head = within(section(id)).getAllByRole('button')[0]!;
  if (head.getAttribute('aria-expanded') !== 'true') {
    await user.click(head);
  }
};

describe('PreferencesPage', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    themeMock.theme = 'system';
    themeMock.setTheme.mockClear();
    themeMock.setTheme.mockImplementation((next: string) => {
      themeMock.theme = next;
    });
    onNavigate.mockClear();
  });
  afterEach(() => vi.restoreAllMocks());

  it('shows the heading, breadcrumb, sign-in line, and Accessibility open', async () => {
    const user = userEvent.setup();
    renderPage();
    expect(
      screen.getByRole('heading', { level: 1, name: 'Preferences' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Saved on this device ·', { exact: false }),
    ).toBeInTheDocument();
    await user.click(screen.getByTestId('prefs-sign-in'));
    expect(onNavigate).toHaveBeenCalledWith('login');
    await user.click(screen.getByRole('link', { name: 'Profile' }));
    expect(onNavigate).toHaveBeenCalledWith('profile');
    expect(within(section('x')).getAllByRole('button')[0]).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(within(section('a')).getByRole('button')).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(screen.getByText('Theme: match system.')).toBeInTheDocument();
    expect(screen.getByText('Standard colours. Standard text.')).toBeInTheDocument();
    expect(screen.getByTestId('prefs-dirty')).toHaveTextContent('No unsaved changes');
    expect(screen.queryByTestId('prefs-section-d')).toBeNull();
  });

  it('opens the Beta section when another page asked for it', () => {
    sessionStorage.setItem(PREFS_OPEN_SECTION_KEY, 'b');
    renderPage({ signedIn: false });
    expect(within(section('b')).getAllByRole('button')[0]).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(sessionStorage.getItem(PREFS_OPEN_SECTION_KEY)).toBeNull();
  });

  it('opens Accessibility when session storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    renderPage();
    expect(within(section('x')).getAllByRole('button')[0]).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('edits a draft, shows Unsaved changes, previews, and applies only on Save', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId('pref-cv-rg'));
    await user.click(screen.getByTestId('pref-text-size-large'));
    await user.click(screen.getByTestId('pref-larger-report-text'));
    await user.click(screen.getByTestId('pref-underline-links'));
    await user.click(screen.getByTestId('pref-reduce-motion'));
    expect(
      screen.getByText('Red-green safe colours. Large text, larger report text.'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('prefs-dirty')).toHaveTextContent('Unsaved changes');
    expect(screen.getByTestId('prefs-preview')).toHaveAttribute('data-cv', 'rg');
    expect(screen.getByTestId('prefs-preview-tac')).toHaveStyle({ fontSize: '19px' });
    expect(readDisplayPreferences().colourVision).toBe('std');

    await openSection(user, 'a');
    await user.click(screen.getByTestId('pref-theme-hcd'));
    await openSection(user, 't');
    await user.click(screen.getByTestId('pref-local-time'));
    expect(screen.getByText('UTC only.')).toBeInTheDocument();
    await openSection(user, 'c');
    await user.selectOptions(screen.getByTestId('pref-report-type'), 'TAF');
    await user.click(screen.getByTestId('pref-keep-remarks'));
    await user.click(screen.getByTestId('pref-convert-on-paste'));
    await user.click(screen.getByTestId('pref-results-collapsed'));
    expect(screen.getByText('TAF by default. Leave out remarks.')).toBeInTheDocument();

    await user.click(screen.getByTestId('prefs-save'));
    await waitFor(() =>
      expect(screen.getByTestId('prefs-dirty')).toHaveTextContent('No unsaved changes'),
    );
    expect(themeMock.setTheme).toHaveBeenCalledWith('hcd');
    expect(readDisplayPreferences()).toMatchObject({
      colourVision: 'rg',
      textSize: 'large',
      largerReportText: true,
      underlineLinks: false,
      reduceMotion: true,
    });
    expect(readAppPreferences()).toMatchObject({
      showLocalTime: false,
      defaultReportType: 'TAF',
      keepRemarks: false,
      convertOnPaste: true,
      startResultsCollapsed: false,
    });
    expect(
      screen.getByText('Saved. Preferences now apply on this device.'),
    ).toBeInTheDocument();
  });

  it('resets the draft to defaults and needs Save to apply', async () => {
    const user = userEvent.setup();
    localStorage.setItem(
      'tac-to-iwxxm.display-preferences',
      JSON.stringify({ colourVision: 'mono', textSize: 'small' }),
    );
    renderPage();
    expect(screen.getByText('Shades only colours. Small text.')).toBeInTheDocument();
    expect(previewSizes(draftModule.savedDraft('system')).text).toBe(12.25);
    await user.click(screen.getByTestId('prefs-reset'));
    expect(screen.getByText('Standard colours. Standard text.')).toBeInTheDocument();
    expect(screen.getByTestId('prefs-dirty')).toHaveTextContent('Unsaved changes');
    expect(readDisplayPreferences().colourVision).toBe('mono');
    await user.click(screen.getByTestId('prefs-save'));
    await waitFor(() => expect(readDisplayPreferences().colourVision).toBe('std'));
  });

  it('turns Beta on, shows Dissemination with its defaults, and lists what Beta adds', async () => {
    const user = userEvent.setup();
    renderPage();
    await openSection(user, 'b');
    expect(
      screen.getByText('Off. Beta pages are hidden from the menu.'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId('pref-beta-adds')).getAllByRole('listitem'),
    ).toHaveLength(4);
    await user.click(screen.getByTestId('pref-show-beta'));
    expect(screen.getByTestId('pref-show-beta-state')).toHaveTextContent('On');
    expect(screen.getByText('On. Beta pages are in the menu.')).toBeInTheDocument();
    await openSection(user, 'd');
    await user.selectOptions(screen.getByTestId('pref-channel'), 'edis');
    await user.selectOptions(screen.getByTestId('pref-format'), 'both');
    expect(
      screen.getByText('Send TAC and IWXXM through EDIS email.'),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole('link', { name: 'Station defaults for bulletin headings' }),
    );
    expect(onNavigate).toHaveBeenCalledWith('dissemination');
    await user.click(screen.getByTestId('prefs-save'));
    await waitFor(() => expect(readDisplayPreferences().showBeta).toBe(true));
    expect(readAppPreferences()).toMatchObject({ channel: 'edis', format: 'both' });
  });

  it('exports history, confirms before clearing local data, and links to Privacy', async () => {
    const user = userEvent.setup();
    const exportSpy = vi
      .spyOn(localData, 'buildDataExport')
      .mockResolvedValue({ schema: 'tac-to-iwxxm-export-v1' } as never);
    const save = vi.spyOn(download, 'downloadJson').mockImplementation(() => undefined);
    const clear = vi.spyOn(localData, 'clearLocalData').mockResolvedValue(3);
    const onCleared = vi.fn();
    render(
      <PreferencesPage
        onOpenCatalog={vi.fn()}
        onNavigate={onNavigate}
        signedIn={false}
      />,
    );
    await openSection(user, 'y');
    expect(screen.getByText('Stored in this browser only.')).toBeInTheDocument();
    await user.click(screen.getByTestId('prefs-export'));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith('tac-to-iwxxm-export.json', {
        schema: 'tac-to-iwxxm-export-v1',
      }),
    );
    expect(exportSpy).toHaveBeenCalledWith(undefined);
    expect(
      screen.getByText('Your history and settings were downloaded.'),
    ).toBeInTheDocument();
    exportSpy.mockRejectedValueOnce(new Error('idb'));
    await user.click(screen.getByTestId('prefs-export'));
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be made');

    await user.click(screen.getByTestId('prefs-clear'));
    const dialog = await screen.findByTestId('prefs-clear-dialog');
    expect(dialog).toHaveAttribute('role', 'alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(clear).not.toHaveBeenCalled();
    await user.click(screen.getByTestId('prefs-clear'));
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    await user.click(await screen.findByTestId('prefs-clear-dialog-confirm'));
    await waitFor(() => expect(clear).toHaveBeenCalled());
    await waitFor(() => expect(reload).toHaveBeenCalled());
    vi.unstubAllGlobals();
    await user.click(screen.getByRole('link', { name: 'Privacy settings' }));
    expect(onNavigate).toHaveBeenCalledWith('privacy');
    expect(onCleared).not.toHaveBeenCalled();
  });

  it('syncs with the account when signed in', async () => {
    const user = userEvent.setup();
    const remote = { ...draftModule.defaultDraft(), theme: 'dark' as const };
    vi.spyOn(draftModule, 'newerAccountDraft').mockResolvedValue(remote);
    const push = vi.spyOn(draftModule, 'pushDraftToAccount').mockResolvedValue(false);
    renderPage({ signedIn: true, accessToken: 'tok' });
    expect(
      screen.getByText('Saved on this device and in your account'),
    ).toBeInTheDocument();
    await waitFor(() => expect(themeMock.setTheme).toHaveBeenCalledWith('dark'));
    expect(screen.getByText('Theme: dark.')).toBeInTheDocument();
    await openSection(user, 'y');
    expect(
      screen.getByText('Stored in this browser and in your account.'),
    ).toBeInTheDocument();
    await user.click(screen.getByTestId('prefs-save'));
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(
      await screen.findByText(/account copy could not be updated/),
    ).toBeInTheDocument();
  });

  it('ignores an account copy that arrives after the page closed, or none', async () => {
    let resolve: (value: draftModule.PreferencesDraft | null) => void = () => undefined;
    vi.spyOn(draftModule, 'newerAccountDraft').mockReturnValue(
      new Promise((r) => (resolve = r)),
    );
    const { unmount } = renderPage({ signedIn: true });
    unmount();
    await act(async () => resolve(draftModule.defaultDraft()));
    expect(themeMock.setTheme).not.toHaveBeenCalled();
    vi.spyOn(draftModule, 'newerAccountDraft').mockResolvedValue(null);
    renderPage({ signedIn: true });
    await act(async () => undefined);
    expect(themeMock.setTheme).not.toHaveBeenCalled();
  });

  it('closes an open section and keeps one open at a time', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(within(section('x')).getAllByRole('button')[0]!);
    expect(within(section('x')).getAllByRole('button')[0]).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await user.click(within(section('t')).getByRole('button'));
    await user.click(within(section('c')).getAllByRole('button')[0]!);
    expect(within(section('t')).getByRole('button')).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('sizes the preview for every text size', () => {
    const d = draftModule.defaultDraft();
    expect(
      previewSizes({ ...d, display: { ...d.display, textSize: 'extra-large' } }),
    ).toEqual({ text: 18, small: 16.25, big: 23, tac: 17 });
    expect(
      previewSizes({ ...d, display: { ...d.display, textSize: 'bogus' as never } })
        .text,
    ).toBe(14);
  });
});
