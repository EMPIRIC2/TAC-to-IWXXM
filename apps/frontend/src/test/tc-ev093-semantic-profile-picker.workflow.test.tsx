/**
 * TC-EV093-001..005 — Conversion library picker on Convert chrome (M1 ICAO-only).
 *
 * Spec: docs/test-plan.md TC-EV093-*; UJ-069;
 * [Corpus: product §F7] [Corpus: product §F35] [Corpus: fr]
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FileConverter } from '../app/components/FileConverter';
import { defaultLibraryId } from '../utils/libraryIds';
import { writeLiveWorkbenchPreferences } from '@/utils/liveWorkbenchPreferences';
import { resetWorkbenchTestStorage } from '@/test/resetWorkbenchTestStorage';
import {
  defaultWmoLibraryDefaultsSync,
  writeWmoLibraryDefaultsSync,
} from '../utils/wmoLibraryDefaultsSync';

const mockConvertMetarToIwxxm = vi.hoisted(() =>
  vi.fn().mockResolvedValue({
    results: [
      {
        name: 'manual_input.txt',
        content: '<iwxxm:METAR>ev093</iwxxm:METAR>',
        source: 'manual_input',
        size_bytes: 40,
      },
    ],
    errors: [],
    issues: [],
    total_processed: 1,
    successful: 1,
    failed: 0,
  }),
);

vi.mock('/utils/supabase/logout', () => ({
  signOutWithScope: vi.fn().mockResolvedValue(true),
}));

vi.mock('/utils/api', () => ({
  convertMetarToIwxxm: mockConvertMetarToIwxxm,
  convertBulletin: vi.fn(),
  ingestCollect: vi.fn(),
  EndpointNotImplementedError: class extends Error {},
  convertTafToIwxxm: vi.fn(),
  fetchLintIssueCatalog: vi.fn().mockResolvedValue({ issues: [] }),
  fetchSelectionOptions: vi
    .fn()
    .mockImplementation(async ({ kind }: { kind: string }) => ({
      kind,
      options: [],
    })),
  fetchSchemaStatus: vi.fn().mockResolvedValue({ profile_pins: {} }),
  lintTac: vi.fn().mockResolvedValue({ ok: true, issues: [], fixes: [] }),
  decodeTac: vi
    .fn()
    .mockResolvedValue({ product: 'METAR', segments: [], residuals: [] }),
  fetchAirportRegion: vi.fn().mockResolvedValue(null),
  validateIwxxm: vi.fn().mockResolvedValue({
    ok: true,
    layers: [],
    issues: [],
  }),
}));

vi.mock('../app/components/TacEditor', () => ({
  TacEditor: ({ id, value, onChange, readOnly, 'aria-label': ariaLabel }: any) => (
    <textarea
      id={id}
      value={value}
      readOnly={readOnly}
      aria-label={ariaLabel}
      data-testid="tac-editor"
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));

vi.mock('../app/components/DecodePanel', () => ({
  DecodePanel: () => null,
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    loading: vi.fn(),
    dismiss: vi.fn(),
    promise: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock('../app/components/IcaoAutocomplete', () => ({
  IcaoAutocomplete: ({ value, onChange, id }: any) => (
    <input
      id={id}
      data-testid="icao-autocomplete"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));

const TAC = 'METAR KJFK 121151Z 18008KT 10SM FEW250 22/14 A3012=';

const GUEST_CONVERSION_IDS = [
  defaultLibraryId('conversion', 'ICAO_2025'),
  defaultLibraryId('conversion', 'US_FAA_NWS'),
  defaultLibraryId('conversion', 'CA_ECCC'),
] as const;

/**
 *
 */
function seedLiveConvertChrome(): void {
  sessionStorage.setItem(
    'metar_guest_converter_state',
    JSON.stringify({
      manualInput: TAC,
      pendingFiles: [],
      convertedFiles: [],
      conversionLog: null,
      conversionParams: {},
    }),
  );
}

/**
 *
 */
function openAdvancedEngines(): void {
  screen.getByTestId('convert-settings').setAttribute('open', '');
}

describe('TC-EV093 — Conversion library picker deepen', () => {
  const defaultProps = {
    onLogout: vi.fn(),
    userEmail: 'ev093@example.com',
    accessToken: 'token',
    onSwitchToAdmin: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    resetWorkbenchTestStorage();
    seedLiveConvertChrome();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  it('TC-EV093-001 points Conversion libraries to Preferences; default ICAO sync', () => {
    render(<FileConverter {...defaultProps} />);
    openAdvancedEngines();
    expect(screen.getByTestId('convert-open-preferences-steps')).toBeVisible();
    expect(screen.queryByTestId('library-pickers-bar')).not.toBeInTheDocument();
    expect(screen.queryByTestId('conversion-library-select')).not.toBeInTheDocument();
    expect(defaultWmoLibraryDefaultsSync().libraryIds.conversionLibraryId).toBe(
      defaultLibraryId('conversion', 'ICAO_2025'),
    );
    for (const id of GUEST_CONVERSION_IDS) {
      expect(id.startsWith('LIB.CONVERSION.')).toBe(true);
    }
    expect(GUEST_CONVERSION_IDS).not.toContain(
      defaultLibraryId('conversion', 'AU_BOM'),
    );
    expect(screen.queryByTestId('profile-type-select')).not.toBeInTheDocument();
    expect(screen.queryByTestId('semantic-profile-help-icon')).not.toBeInTheDocument();
  });

  it('TC-EV093-003 falls back to ICAO conversionLibraryId when US_FAA_NWS synced (#1803)', async () => {
    const user = userEvent.setup();
    writeWmoLibraryDefaultsSync({
      profile: 'ICAO_2025',
      libraryIds: {
        ...defaultWmoLibraryDefaultsSync().libraryIds,
        conversionLibraryId: defaultLibraryId('conversion', 'US_FAA_NWS'),
      },
    });
    render(<FileConverter {...defaultProps} />);
    openAdvancedEngines();
    writeLiveWorkbenchPreferences({ liveIwxxm: false });
    fireEvent.change(screen.getByLabelText(/enter metar data manually/i), {
      target: { value: TAC },
    });
    await user.click(screen.getByTestId('convert-button'));
    await waitFor(() => {
      expect(mockConvertMetarToIwxxm).toHaveBeenCalledTimes(1);
    });
    expect(mockConvertMetarToIwxxm).toHaveBeenCalledWith(
      expect.objectContaining({
        conversionLibraryId: defaultLibraryId('conversion', 'ICAO_2025'),
        profile: 'ICAO_2025',
      }),
    );
  });

  it('TC-EV093-004 CA LIB id via sync does not show CA metadata or pin 3.0.0', async () => {
    const user = userEvent.setup();
    writeWmoLibraryDefaultsSync({
      profile: 'ICAO_2025',
      libraryIds: {
        ...defaultWmoLibraryDefaultsSync().libraryIds,
        conversionLibraryId: defaultLibraryId('conversion', 'CA_ECCC'),
      },
    });
    render(<FileConverter {...defaultProps} />);
    openAdvancedEngines();
    expect(screen.queryByTestId('ca-eccc-profile-metadata')).not.toBeInTheDocument();
    await user.click(screen.getByLabelText(/expand parameters/i));
    const version = document.querySelector('#param-iwxxm-version') as HTMLSelectElement;
    expect(version.value).toBe('2025-2');
  });

  it('TC-EV093-005 shows library bar trust copy without internal doc refs', async () => {
    const user = userEvent.setup();
    render(<FileConverter {...defaultProps} />);
    openAdvancedEngines();

    const summary = screen.getByTestId('product-profile-bar-summary');
    expect(summary.textContent).toMatch(/does not set destinations/i);
    expect(summary.textContent).toMatch(/editable overlays/i);
    expect(summary.textContent).not.toMatch(/ADR-|EV-|Corpus:|#\d{3,}/);

    expect(screen.getByTestId('convert-open-preferences-steps')).toBeVisible();
    expect(screen.queryByTestId('library-pickers-bar')).not.toBeInTheDocument();
    expect(screen.queryByTestId('conversion-library-select')).not.toBeInTheDocument();
    expect(screen.queryByTestId('decoding-library-select')).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('tac-validation-library-select'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('iwxxm-validation-library-select'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('dissemination-library-select'),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId('semantic-profile-help-icon')).not.toBeInTheDocument();
    expect(screen.queryByTestId('exchange-profile-help-icon')).not.toBeInTheDocument();

    const bar = screen.getByTestId('product-profile-bar');
    expect(bar).not.toContainElement(screen.getByTestId('semantic-profile-help'));
    expect(bar).not.toContainElement(screen.getByTestId('exchange-profile-help'));

    const trust = screen.getByTestId('product-profile-trust-details');
    trust.setAttribute('open', '');
    const help = within(trust).getByTestId('semantic-profile-help');
    expect(help.textContent).toMatch(/does not set destinations/i);
    expect(help.textContent).toMatch(/does not make national overlays editable/i);
    expect(help.textContent).not.toMatch(/ADR-|EV-|Corpus:|#\d{3,}/);
    expect(user).toBeTruthy();
  });
});
