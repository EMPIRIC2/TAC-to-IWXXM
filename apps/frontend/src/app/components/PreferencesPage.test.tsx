/**
 * Preferences shell page — success / mutation / failure / validation matrix.
 * TC-PREF-TAB-* seeds from EV-ui-nav-prefs-eval SPEC-2.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  PreferencesPage,
  initialLibraryValuesFromStorage,
  persistConversionStepLibraries,
} from './PreferencesPage';
import {
  defaultWmoLibraryDefaultsSync,
  readWmoLibraryDefaultsSync,
  WMO_LIBRARY_DEFAULTS_SYNC_KEY,
} from '@/utils/wmoLibraryDefaultsSync';
import { defaultLibraryId } from '@/utils/libraryIds';
import { PREFERENCES_STORAGE_KEY } from './UserPreferencesDialog';

const mockToast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
}));

const selectionOptionsMock = vi.hoisted(() => ({
  fetchSelectionOptions: vi.fn().mockImplementation(async (kind: string) => {
    if (kind === 'conversion') {
      return {
        options: [
          { id: 'LIB.CONVERSION.ICAO_2025', label: 'ICAO conversion' },
          { id: 'LIB.CONVERSION.US_FAA_NWS', label: 'US conversion' },
        ],
      };
    }
    return {
      options: [
        { id: 'LIB.DECODING.ICAO_2025', label: 'ICAO decoding' },
        { id: 'LIB.DECODING.US_FAA_NWS', label: 'US decoding' },
      ],
    };
  }),
}));

vi.mock('sonner', () => ({
  toast: mockToast,
}));

vi.mock('../../utils/api', () => ({
  fetchSelectionOptions: selectionOptionsMock.fetchSelectionOptions,
}));

vi.mock('./LibraryPickersBar', () => ({
  LibraryPickersBar: ({
    onChange,
  }: {
    onChange: (
      next: Record<string, string>,
      conversionEngineProfileId?: string,
    ) => void;
  }) => (
    <div data-testid="library-pickers-bar">
      <button
        type="button"
        data-testid="decoding-library-select"
        onClick={() =>
          onChange({
            decodingLibraryId: 'LIB.DECODING.US_FAA_NWS',
            tacValidationLibraryId: 'LIB.TAC_VALIDATION.ICAO_2025',
            iwxxmValidationLibraryId: 'LIB.IWXXM_VALIDATION.ICAO_2025',
            conversionLibraryId: 'LIB.CONVERSION.ICAO_2025',
            disseminationLibraryId: '',
          })
        }
      >
        Change decoding
      </button>
      <select data-testid="conversion-library-select" aria-label="Conversion" />
      <button
        type="button"
        data-testid="force-conversion-profile-change"
        onClick={() =>
          onChange(
            {
              decodingLibraryId: 'LIB.DECODING.ICAO_2025',
              tacValidationLibraryId: 'LIB.TAC_VALIDATION.ICAO_2025',
              iwxxmValidationLibraryId: 'LIB.IWXXM_VALIDATION.ICAO_2025',
              conversionLibraryId: 'LIB.CONVERSION.US_FAA_NWS',
              disseminationLibraryId: '',
            },
            'US_FAA_NWS',
          )
        }
      >
        Change conversion profile
      </button>
    </div>
  ),
}));

describe('PreferencesPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    localStorage.clear();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('renders Account & display and Conversion steps (TC-PREF-TAB-006 success)', async () => {
    render(<PreferencesPage userEmail="ops@example.com" onOpenConvert={vi.fn()} />);

    expect(screen.getByTestId('preferences-page')).toBeInTheDocument();
    expect(screen.getByTestId('preferences-account-display')).toHaveTextContent(
      /account & display/i,
    );
    expect(screen.getByTestId('preferences-conversion-steps')).toHaveTextContent(
      /conversion steps/i,
    );
    expect(await screen.findByTestId('library-pickers-bar')).toBeInTheDocument();
    expect(screen.getByTestId('preferences-open-convert')).toBeInTheDocument();
  });

  it('saves Account & display preferences (TC-PREF-TAB-001 create / TC-PREF-TAB-002 update)', async () => {
    const onPreferencesSaved = vi.fn();
    const user = userEvent.setup();
    render(
      <PreferencesPage
        userEmail="ops@example.com"
        onPreferencesSaved={onPreferencesSaved}
      />,
    );

    const displayName = await screen.findByTestId('preferences-display-name');
    await user.clear(displayName);
    await user.type(displayName, 'Ops Desk');
    await user.selectOptions(
      screen.getByTestId('preferences-output-extension'),
      '.iwxxm',
    );
    await user.click(screen.getByTestId('preferences-save'));

    await waitFor(() => {
      expect(mockToast.success).toHaveBeenCalledWith('Preferences saved successfully');
    });
    const stored = JSON.parse(
      localStorage.getItem(PREFERENCES_STORAGE_KEY) || '{}',
    ) as Record<string, unknown>;
    expect(stored.displayName).toBe('Ops Desk');
    expect(stored.outputFileExtension).toBe('.iwxxm');
    expect(onPreferencesSaved).toHaveBeenCalledTimes(1);
  });

  it('resets Account & display after confirm (TC-PREF-TAB-003)', async () => {
    localStorage.setItem(
      PREFERENCES_STORAGE_KEY,
      JSON.stringify({
        displayName: 'Custom',
        outputFileExtension: '.iwxxm',
      }),
    );
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(<PreferencesPage userEmail="ops@example.com" />);

    await screen.findByDisplayValue('Custom');
    await user.click(screen.getByTestId('preferences-reset-defaults'));

    await waitFor(() => {
      expect(screen.getByTestId('preferences-display-name')).toHaveValue('ops');
      expect(screen.getByTestId('preferences-output-extension')).toHaveValue('.xml');
    });
  });

  it('toasts when Account & display save fails', async () => {
    const user = userEvent.setup();
    render(<PreferencesPage userEmail="ops@example.com" />);
    await screen.findByTestId('preferences-display-name');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    await user.click(screen.getByTestId('preferences-save'));
    await waitFor(() => {
      expect(mockToast.error).toHaveBeenCalledWith('Failed to save preferences');
    });
    expect(screen.getByTestId('preferences-save-error')).toBeInTheDocument();
  });

  it('rejects invalid output extension on save (validation fail)', async () => {
    localStorage.setItem(
      PREFERENCES_STORAGE_KEY,
      JSON.stringify({
        displayName: 'Ops',
        outputFileExtension: '.bad',
      }),
    );
    const user = userEvent.setup();
    render(<PreferencesPage userEmail="ops@example.com" />);
    await screen.findByTestId('preferences-display-name');
    // Invalid extension leaves select empty; save must fail closed.
    await user.click(screen.getByTestId('preferences-save'));
    await waitFor(() => {
      expect(mockToast.error).toHaveBeenCalledWith('Invalid output file extension');
    });
    expect(screen.getByTestId('preferences-extension-error')).toBeInTheDocument();
  });

  it('accepts a valid output extension (validation pass)', async () => {
    const user = userEvent.setup();
    render(<PreferencesPage userEmail="ops@example.com" />);
    await screen.findByTestId('preferences-display-name');
    await user.selectOptions(
      screen.getByTestId('preferences-output-extension'),
      '.txt',
    );
    await user.click(screen.getByTestId('preferences-save'));
    await waitFor(() => {
      expect(mockToast.success).toHaveBeenCalledWith('Preferences saved successfully');
    });
    const stored = JSON.parse(
      localStorage.getItem(PREFERENCES_STORAGE_KEY) || '{}',
    ) as Record<string, unknown>;
    expect(stored.outputFileExtension).toBe('.txt');
  });

  it('persists Conversion step library changes (TC-PREF-TAB-004)', async () => {
    const user = userEvent.setup();
    render(<PreferencesPage userEmail="ops@example.com" />);
    await user.click(await screen.findByTestId('decoding-library-select'));

    await waitFor(() => {
      const sync = readWmoLibraryDefaultsSync();
      expect(sync?.libraryIds.decodingLibraryId).toBe(
        defaultLibraryId('decoding', 'US_FAA_NWS'),
      );
    });
    const prefs = JSON.parse(
      localStorage.getItem(PREFERENCES_STORAGE_KEY) || '{}',
    ) as Record<string, unknown>;
    expect(prefs.decodingLibraryId).toBe(defaultLibraryId('decoding', 'US_FAA_NWS'));
    expect(mockToast.success).toHaveBeenCalledWith('Conversion steps updated');
  });

  it('conversion library change coerces profile and fills dissemination', async () => {
    const user = userEvent.setup();
    render(<PreferencesPage userEmail="ops@example.com" />);
    await user.click(await screen.findByTestId('force-conversion-profile-change'));
    await waitFor(() => {
      const sync = readWmoLibraryDefaultsSync();
      expect(sync?.libraryIds.conversionLibraryId).toBe(
        defaultLibraryId('conversion', 'US_FAA_NWS'),
      );
      expect(sync?.libraryIds.disseminationLibraryId).toBeTruthy();
      expect(sync?.profile).toBeTruthy();
    });
  });

  it('resets Conversion steps to WMO defaults (TC-PREF-TAB-005)', async () => {
    const custom = defaultWmoLibraryDefaultsSync();
    custom.libraryIds.decodingLibraryId = defaultLibraryId('decoding', 'US_FAA_NWS');
    persistConversionStepLibraries(custom);

    const user = userEvent.setup();
    render(<PreferencesPage userEmail="ops@example.com" />);
    await screen.findByTestId('decoding-library-select');
    await user.click(screen.getByTestId('reset-wmo-library-defaults'));

    const defaults = defaultWmoLibraryDefaultsSync();
    await waitFor(() => {
      expect(readWmoLibraryDefaultsSync()).toEqual(defaults);
    });
    expect(mockToast.success).toHaveBeenCalledWith(
      'Conversion steps reset to WMO defaults',
    );
  });

  it('loads library values from WMO sync helpers', () => {
    expect(initialLibraryValuesFromStorage().profile).toBe('ICAO_2025');
    localStorage.setItem(
      WMO_LIBRARY_DEFAULTS_SYNC_KEY,
      JSON.stringify(defaultWmoLibraryDefaultsSync()),
    );
    expect(initialLibraryValuesFromStorage().values.conversionLibraryId).toBe(
      defaultLibraryId('conversion', 'ICAO_2025'),
    );
  });

  it('Open Convert callback fires', async () => {
    const onOpenConvert = vi.fn();
    const user = userEvent.setup();
    render(
      <PreferencesPage userEmail="ops@example.com" onOpenConvert={onOpenConvert} />,
    );
    await user.click(screen.getByTestId('preferences-open-convert'));
    expect(onOpenConvert).toHaveBeenCalledTimes(1);
  });

  it('persistConversionStepLibraries tolerates invalid prefs JSON', () => {
    localStorage.setItem(PREFERENCES_STORAGE_KEY, '{not-json');
    persistConversionStepLibraries(defaultWmoLibraryDefaultsSync());
    const stored = JSON.parse(
      localStorage.getItem(PREFERENCES_STORAGE_KEY) || '{}',
    ) as Record<string, unknown>;
    expect(stored.profile).toBe('ICAO_2025');
  });

  it('surfaces conversion-step save failures', async () => {
    const user = userEvent.setup();
    vi.spyOn(
      await import('@/utils/wmoLibraryDefaultsSync'),
      'writeWmoLibraryDefaultsSync',
    ).mockImplementation(() => {
      throw new Error('quota');
    });
    render(<PreferencesPage userEmail="ops@example.com" />);
    await user.click(await screen.findByTestId('decoding-library-select'));
    await waitFor(() => {
      expect(mockToast.error).toHaveBeenCalledWith('Failed to save conversion steps');
    });
  });

  it('surfaces conversion-step reset failures', async () => {
    const user = userEvent.setup();
    vi.spyOn(
      await import('@/utils/wmoLibraryDefaultsSync'),
      'resetWmoLibraryDefaultsSync',
    ).mockImplementation(() => {
      throw new Error('reset failed');
    });
    render(<PreferencesPage userEmail="ops@example.com" />);
    await screen.findByTestId('decoding-library-select');
    await user.click(screen.getByTestId('reset-wmo-library-defaults'));
    await waitFor(() => {
      expect(mockToast.error).toHaveBeenCalledWith('Failed to reset conversion steps');
    });
  });
});
