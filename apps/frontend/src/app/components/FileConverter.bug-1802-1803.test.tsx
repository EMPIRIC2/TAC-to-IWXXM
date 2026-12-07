/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Guest workbench reset after sign-out (#1802) and shipped-line fallback for
 * restored sessions (#1803).
 *
 * Trace: F31 / F21 / F35 / F36 (superseded) / UJ-046 / TC-EV060-1006-003.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { acknowledgeSiteTerms } from '@/utils/privacyPreferences';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FileConverter } from './FileConverter';
import { convertMetarToIwxxm } from '@/utils/api';
import { CONVERT_LIBRARY_SHIPPED_FALLBACK_NOTE } from '@/utils/conversionProfilesCopy';
import { defaultLibraryId } from '@/utils/libraryIds';
import { toast } from 'sonner';

const mockConvert = vi.mocked(convertMetarToIwxxm);
const mockToast = vi.mocked(toast);

vi.mock('@/hooks/useWorkSessionSync', () => ({
  AUTOSAVE_DEBOUNCE_MS: 3000,
  useWorkSessionSync: (options: { sessionStatus?: string | null }) => ({
    isReadOnly: options.sessionStatus === 'finished',
    saveIndicator: 'saved' as const,
    scheduleAutoSave: vi.fn(),
    persistSession: vi.fn().mockResolvedValue(null),
  }),
}));

vi.mock('/utils/supabase/logout', () => ({
  signOutWithScope: vi.fn().mockResolvedValue(true),
}));

vi.mock('/utils/api', () => ({
  convertMetarToIwxxm: vi.fn(),
  massIngestFiles: vi.fn(),
  fetchLintIssueCatalog: vi.fn().mockResolvedValue({ issues: [] }),
  fetchSchemaStatus: vi.fn().mockResolvedValue({ profile_pins: {} }),
  fetchSelectionOptions: vi.fn().mockResolvedValue({ kind: 'conversion', options: [] }),
  lintTac: vi.fn().mockResolvedValue({ ok: true, issues: [], fixes: [] }),
  decodeTac: vi
    .fn()
    .mockResolvedValue({ product: 'METAR', segments: [], residuals: [] }),
}));

vi.mock('./TacEditor', () => ({
  TacEditor: ({
    id,
    value,
    onChange,
    readOnly,
    'aria-label': ariaLabel,
  }: {
    id?: string;
    value: string;
    onChange: (v: string) => void;
    readOnly?: boolean;
    'aria-label'?: string;
  }) => (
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

vi.mock('./DecodePanel', () => ({ DecodePanel: () => null }));
vi.mock('./LiveWorldMap', () => ({ LiveWorldMap: () => null }));
vi.mock('/utils/databaseUpload', () => ({
  uploadConvertedFiles: vi.fn(),
  CONVERT_AND_SEND_UPLOAD_OPTIONS: {},
}));
vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));
vi.mock('./DatabaseUploadDialog', () => ({ DatabaseUploadDialog: () => null }));
vi.mock('./UserPreferencesDialog', () => ({ UserPreferencesDialog: () => null }));
vi.mock('./ThemeToggle', () => ({ ThemeToggle: () => null }));
vi.mock('./IcaoAutocomplete', () => ({ IcaoAutocomplete: () => null }));
vi.mock('./AirportDetailsCard', () => ({ AirportDetailsCard: () => null }));
vi.mock('./WorkHistorySidebar', () => ({ WorkHistorySidebar: () => null }));
vi.mock('./ErrorLogPanel', () => ({ ErrorLogPanel: () => null }));
vi.mock('/utils/guestConverterState', () => ({
  readGuestConverterState: vi.fn(() => null),
  saveGuestConverterState: vi.fn(),
  clearGuestConverterState: vi.fn(),
}));

const SIGMET_TAC =
  'WSUS31 KKCI 071455\nSIGMET ALFA 1 VALID 071455/071855 KKCI-\nKZNY NEW YORK FIR SEV TURB FCST=';

/**
 * Server session saved before the ICAO-only cut (admin account, 2026-10-31).
 */
function legacyUsSession(overrides: Record<string, unknown> = {}) {
  return {
    id: 'sess-legacy-us',
    status: 'wip',
    product: 'sigmet',
    title: 'Legacy US SIGMET',
    manual_tac: SIGMET_TAC,
    pending_files: [{ name: 'queued.txt', content: 'METAR KJFK 121251Z=' }],
    converted_results: [],
    errors: ['stale error'],
    issues: [],
    conversion_params: {
      product: 'SIGMET',
      profile: 'US_FAA_NWS',
      conversion_library_id: defaultLibraryId('conversion', 'US_FAA_NWS'),
      output_filename: 'admin-output',
    },
    kv_upload_key: null,
    deleted_at: null,
    user_id: 'admin',
    created_at: '2026-10-31T00:00:00Z',
    updated_at: '2026-10-31T00:00:00Z',
    ...overrides,
  } as any;
}

describe('#1802 sign-out returns the workbench to guest defaults', () => {
  beforeEach(() => {
    localStorage.clear();
    // Stage convert-time terms gate (#1790): jsdom clear() does not re-acknowledge.
    acknowledgeSiteTerms();
    mockConvert.mockReset();
    mockToast.info.mockReset();
    mockConvert.mockResolvedValue({
      results: [{ iwxxm_xml: '<iwxxm/>', name: 'manual.txt', tac_input: 'METAR' }],
      errors: [],
      issues: [],
    } as any);
  });

  it('clears product, TAC, queue, and filename when the hydrated session is cleared', async () => {
    const { rerender } = render(
      <FileConverter
        accessToken="admin-jwt"
        isGuest={false}
        activeWorkSessionId="sess-legacy-us"
        loadedWorkSession={legacyUsSession()}
      />,
    );

    expect(screen.getByTestId('product-type-select')).toHaveValue('SIGMET');
    expect(screen.getByTestId('tac-editor')).toHaveValue(SIGMET_TAC);
    expect(screen.getByTestId('operator-work-queue')).toBeInTheDocument();

    // App.handleLogout: token cleared, session and active id set to null together.
    rerender(
      <FileConverter
        accessToken=""
        isGuest
        activeWorkSessionId={null}
        loadedWorkSession={null}
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('product-type-select')).toHaveValue('auto');
    });
    expect(screen.getByTestId('tac-editor')).toHaveValue('');
    expect(screen.queryByTestId('operator-work-queue')).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue('admin-output')).not.toBeInTheDocument();

    // The guest's next convert carries guest defaults, not the admin's session.
    fireEvent.change(screen.getByTestId('tac-editor'), {
      target: { value: 'METAR KJFK 121251Z 18004KT 10SM FEW020 18/12 A3012=' },
    });
    fireEvent.click(screen.getByTestId('convert-button'));
    await waitFor(() => {
      expect(mockConvert).toHaveBeenCalled();
    });
    const call = mockConvert.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(call.product).not.toBe('SIGMET');
    expect(call.conversionLibraryId).toBe(defaultLibraryId('conversion', 'ICAO_2025'));
  });

  it('applies stored guest preferences on reset, as the mount-time loader does', async () => {
    localStorage.setItem(
      'metar_converter_preferences',
      JSON.stringify({ product: 'TAF', issuingCenter: 'KDEN' }),
    );
    // Mount as the signed-in user first; the session arrives after the
    // preferences loader has run (as initializeWorkSessions does in App).
    const { rerender } = render(
      <FileConverter
        accessToken="admin-jwt"
        isGuest={false}
        loadedWorkSession={null}
      />,
    );
    rerender(
      <FileConverter
        accessToken="admin-jwt"
        isGuest={false}
        loadedWorkSession={legacyUsSession()}
      />,
    );
    expect(screen.getByTestId('product-type-select')).toHaveValue('SIGMET');

    rerender(<FileConverter accessToken="" isGuest loadedWorkSession={null} />);
    await waitFor(() => {
      expect(screen.getByTestId('product-type-select')).toHaveValue('TAF');
    });
  });

  it('does not reset a guest who never hydrated a session', () => {
    const { rerender } = render(<FileConverter loadedWorkSession={null} />);
    fireEvent.change(screen.getByTestId('tac-editor'), {
      target: { value: 'METAR KJFK 121251Z=' },
    });
    rerender(<FileConverter loadedWorkSession={null} accessToken="" />);
    expect(screen.getByTestId('tac-editor')).toHaveValue('METAR KJFK 121251Z=');
  });

  it('re-hydrates a local guest session loaded after sign-out', async () => {
    const { rerender } = render(
      <FileConverter
        accessToken="admin-jwt"
        isGuest={false}
        loadedWorkSession={legacyUsSession()}
      />,
    );
    rerender(<FileConverter accessToken="" isGuest loadedWorkSession={null} />);
    await waitFor(() => {
      expect(screen.getByTestId('tac-editor')).toHaveValue('');
    });
    rerender(
      <FileConverter
        accessToken=""
        isGuest
        loadedWorkSession={legacyUsSession({
          id: 'local-guest-draft',
          manual_tac: 'METAR EGLL 121250Z 24008KT 9999 FEW030 15/08 Q1015=',
          pending_files: [],
          conversion_params: { product: 'METAR' },
          errors: [],
        })}
      />,
    );
    expect(screen.getByTestId('tac-editor')).toHaveValue(
      'METAR EGLL 121250Z 24008KT 9999 FEW030 15/08 Q1015=',
    );
    expect(screen.getByTestId('product-type-select')).toHaveValue('METAR');
  });
});

describe('#1803 restored sessions fall back to the shipped ICAO line', () => {
  beforeEach(() => {
    localStorage.clear();
    // Stage convert-time terms gate (#1790): jsdom clear() does not re-acknowledge.
    acknowledgeSiteTerms();
    mockConvert.mockReset();
    mockToast.info.mockReset();
    mockConvert.mockResolvedValue({
      results: [{ iwxxm_xml: '<iwxxm/>', name: 'manual.txt', tac_input: 'METAR' }],
      errors: [],
      issues: [],
    } as any);
  });

  it('converts a legacy US_FAA_NWS session with LIB.CONVERSION.ICAO_2025 and notes the fallback', async () => {
    render(
      <FileConverter
        accessToken="admin-jwt"
        isGuest={false}
        loadedWorkSession={legacyUsSession({
          manual_tac: 'METAR KJFK 121251Z 18004KT 10SM FEW020 18/12 A3012=',
          pending_files: [],
          errors: [],
          conversion_params: {
            product: 'METAR',
            profile: 'US_FAA_NWS',
            conversion_library_id: defaultLibraryId('conversion', 'US_FAA_NWS'),
            decoding_library_id: defaultLibraryId('decoding', 'CA_ECCC'),
          },
        })}
      />,
    );
    expect(mockToast.info).toHaveBeenCalledWith(CONVERT_LIBRARY_SHIPPED_FALLBACK_NOTE);

    fireEvent.click(screen.getByTestId('convert-button'));
    await waitFor(() => {
      expect(mockConvert).toHaveBeenCalledWith(
        expect.objectContaining({
          conversionLibraryId: defaultLibraryId('conversion', 'ICAO_2025'),
          decodingLibraryId: defaultLibraryId('decoding', 'ICAO_2025'),
        }),
      );
    });
  });

  it('notes the fallback when only the profile is unshipped', () => {
    render(
      <FileConverter
        accessToken="admin-jwt"
        isGuest={false}
        loadedWorkSession={legacyUsSession({
          conversion_params: { product: 'METAR', profile: 'US_FAA_NWS' },
        })}
      />,
    );
    expect(mockToast.info).toHaveBeenCalledWith(CONVERT_LIBRARY_SHIPPED_FALLBACK_NOTE);
  });

  it('stays quiet for an ICAO session', () => {
    render(
      <FileConverter
        accessToken="admin-jwt"
        isGuest={false}
        loadedWorkSession={legacyUsSession({
          conversion_params: {
            product: 'METAR',
            profile: 'ICAO_2025',
            conversion_library_id: defaultLibraryId('conversion', 'ICAO_2025'),
          },
        })}
      />,
    );
    expect(mockToast.info).not.toHaveBeenCalledWith(
      CONVERT_LIBRARY_SHIPPED_FALLBACK_NOTE,
    );
  });
});
