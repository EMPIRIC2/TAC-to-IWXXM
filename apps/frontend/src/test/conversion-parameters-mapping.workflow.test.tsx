/* eslint-disable @typescript-eslint/no-explicit-any */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FileConverter } from '../app/components/FileConverter';
import { writeLiveWorkbenchPreferences } from '@/utils/liveWorkbenchPreferences';
import { resetWorkbenchTestStorage } from '@/test/resetWorkbenchTestStorage';

const mockSignOutWithScope = vi.hoisted(() => vi.fn().mockResolvedValue(true));
const mockConvertMetarToIwxxm = vi.hoisted(() =>
  vi.fn().mockResolvedValue({
    results: [
      {
        name: 'manual_input.txt',
        content: '<iwxxm:METAR>mapped</iwxxm:METAR>',
        source: 'manual_input',
        size_bytes: 29,
      },
    ],
    errors: [],
    issues: [],
    total_processed: 1,
    successful: 1,
    failed: 0,
  }),
);
const mockToast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  loading: vi.fn(),
  dismiss: vi.fn(),
  promise: vi.fn(),
  info: vi.fn(),
}));

vi.mock('/utils/supabase/logout', () => ({
  signOutWithScope: mockSignOutWithScope,
}));

vi.mock('/utils/api', () => ({
  convertMetarToIwxxm: mockConvertMetarToIwxxm,
  convertBulletin: vi.fn(),
  ingestCollect: vi.fn(),
  EndpointNotImplementedError: class extends Error {},
  convertTafToIwxxm: vi.fn().mockResolvedValue({ success: true, data: '<iwxxm />' }),
  fetchLintIssueCatalog: vi.fn().mockResolvedValue({ issues: [] }),
  fetchSchemaStatus: vi.fn().mockResolvedValue({
    profile_pins: {
      ca_eccc: { extension_bundle_available: true, iwxxm_version: '3.0.0' },
    },
  }),
  lintTac: vi.fn().mockResolvedValue({
    ok: true,
    issues: [],
    fixes: [],
  }),
  decodeTac: vi
    .fn()
    .mockResolvedValue({ product: 'METAR', segments: [], residuals: [] }),
  fetchAirportRegion: vi
    .fn()
    .mockResolvedValue({ airport_code: 'KJFK', icao_region: 'NAM' }),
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
  toast: mockToast,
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

const TAC_SEED = 'METAR KJFK 121251Z 18004KT=';

/**
 * Open Settings then expand Conversion parameters (UJ-089 declutter).
 */
async function openExpandedParameters(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  await user.click(screen.getByTestId('convert-settings-cog'));
  await user.click(screen.getByLabelText(/expand parameters/i));
}

describe('UI Workflow: Conversion Parameter Mapping', () => {
  const defaultProps = {
    onLogout: vi.fn(),
    userEmail: 'mapping@example.com',
    accessToken: 'mapping-token',
    onSwitchToAdmin: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    resetWorkbenchTestStorage();
    // Seed TAC so calm empty hero does not hide Settings chrome.
    sessionStorage.setItem(
      'metar_guest_converter_state',
      JSON.stringify({
        manualInput: TAC_SEED,
        pendingFiles: [],
        convertedFiles: [],
        conversionLog: null,
        conversionParams: {},
      }),
    );
  });

  it('sends selected IWXXM version in conversion API payload', async () => {
    const user = userEvent.setup();
    const { container } = render(<FileConverter {...defaultProps} />);
    writeLiveWorkbenchPreferences({ liveIwxxm: false });

    await openExpandedParameters(user);

    const iwxxmVersion = container.querySelector(
      '#param-iwxxm-version',
    ) as HTMLSelectElement;
    await user.selectOptions(iwxxmVersion, '2023-1');

    const manualInput = screen.getByLabelText(/enter metar data manually/i);
    fireEvent.change(manualInput, {
      target: {
        value: 'METAR KJFK 121251Z 24016G28KT 3SM -RA BR BKN020 OVC040 14/11 A2990',
      },
    });

    await user.click(screen.getByTestId('convert-button'));

    await waitFor(() => {
      expect(mockConvertMetarToIwxxm).toHaveBeenCalledTimes(1);
    });

    expect(mockConvertMetarToIwxxm).toHaveBeenCalledWith(
      expect.objectContaining({
        manualText:
          'METAR KJFK 121251Z 24016G28KT 3SM -RA BR BKN020 OVC040 14/11 A2990',
        iwxxmVersion: '2023-1',
        // : Strict defaults OFF → no post-convert validate_output.
        strict: false,
        validateOutput: false,
        validationLevel: 'basic',
        stopOnError: false,
        // EV-1051: signed-in convert always forwards Bearer (preset_id auth).
        accessToken: 'mapping-token',
      }),
    );
  });

  it('maps bulletin, issuing centre, and onError fail without soft-preview', async () => {
    const user = userEvent.setup();
    const { container } = render(<FileConverter {...defaultProps} />);
    writeLiveWorkbenchPreferences({ liveIwxxm: false });

    await openExpandedParameters(user);

    const bulletinId = container.querySelector(
      '#param-bulletin-id',
    ) as HTMLInputElement;
    await user.clear(bulletinId);
    await user.type(bulletinId, 'saaa00');

    const onError = container.querySelector('#param-on-error') as HTMLSelectElement;
    await user.selectOptions(onError, 'fail');

    expect(screen.queryByTestId('soft-preview-toggle')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/enter metar data manually/i), {
      target: {
        value: 'METAR KJFK 121251Z 24016G28KT 10SM FEW250 14/11 A2990',
      },
    });

    await user.click(screen.getByTestId('convert-button'));

    await waitFor(() => {
      expect(mockConvertMetarToIwxxm).toHaveBeenCalledTimes(1);
    });

    expect(mockConvertMetarToIwxxm).toHaveBeenCalledWith(
      expect.objectContaining({
        bulletinId: 'SAAA00',
        stopOnError: true,
        preview: false,
      }),
    );
  });
  it('sends the same bar fields on live preview convert', async () => {
    vi.useFakeTimers();
    try {
      const { container } = render(<FileConverter {...defaultProps} />);

      screen.getByTestId('convert-settings').setAttribute('open', '');
      fireEvent.click(screen.getByLabelText(/expand parameters/i));
      const bulletinId = container.querySelector(
        '#param-bulletin-id',
      ) as HTMLInputElement;
      fireEvent.change(bulletinId, { target: { value: 'saaa00' } });
      const logLevel = container.querySelector('#param-log-level') as HTMLSelectElement;
      fireEvent.change(logLevel, { target: { value: 'WARNING' } });

      fireEvent.change(screen.getByLabelText(/enter metar data manually/i), {
        target: {
          value: 'METAR KJFK 121251Z 24016G28KT 10SM FEW250 14/11 A2990',
        },
      });

      await act(async () => {
        await vi.advanceTimersByTimeAsync(350);
        await Promise.resolve();
      });

      expect(mockConvertMetarToIwxxm).toHaveBeenCalledWith(
        expect.objectContaining({
          bulletinId: 'SAAA00',
          logLevel: 'WARNING',
          includeNilReasons: true,
          preview: true,
          validateOutput: false,
          validationLevel: 'basic',
        }),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('maps default parameters from saved preferences before conversion', async () => {
    localStorage.setItem(
      'metar_converter_preferences',
      JSON.stringify({
        bulletinIdExample: 'ABCD12',
        issuingCenter: 'KLAX',
        iwxxmVersion: '2023-1',
        strictValidation: false,
        includeNilReasons: false,
        onError: 'skip',
        logLevel: 'DEBUG',
      }),
    );

    const user = userEvent.setup();
    const { container } = render(<FileConverter {...defaultProps} />);

    await openExpandedParameters(user);

    const bulletinId = container.querySelector(
      '#param-bulletin-id',
    ) as HTMLInputElement;
    const issuingCenter = container.querySelector(
      '#param-issuing-center',
    ) as HTMLInputElement;
    const iwxxmVersion = container.querySelector(
      '#param-iwxxm-version',
    ) as HTMLSelectElement;
    const onError = container.querySelector('#param-on-error') as HTMLSelectElement;
    const logLevel = container.querySelector('#param-log-level') as HTMLSelectElement;

    expect(bulletinId.value).toBe('ABCD12');
    expect(issuingCenter.value).toBe('KLAX');
    expect(iwxxmVersion.value).toBe('2023-1');
    expect(onError.value).toBe('skip');
    expect(logLevel.value).toBe('DEBUG');
  });

  it('updates mapped payload when user changes version after preferences load', async () => {
    localStorage.setItem(
      'metar_converter_preferences',
      JSON.stringify({
        bulletinIdExample: 'WXYZ34',
        issuingCenter: 'KSEA',
        iwxxmVersion: '2023-1',
        strictValidation: true,
        includeNilReasons: true,
        onError: 'warn',
        logLevel: 'INFO',
      }),
    );

    const user = userEvent.setup();
    const { container } = render(<FileConverter {...defaultProps} />);
    writeLiveWorkbenchPreferences({ liveIwxxm: false });

    await openExpandedParameters(user);
    const iwxxmVersion = container.querySelector(
      '#param-iwxxm-version',
    ) as HTMLSelectElement;
    await user.selectOptions(iwxxmVersion, '2025-2');

    fireEvent.change(screen.getByLabelText(/enter metar data manually/i), {
      target: { value: 'METAR KDEN 121653Z 02006KT 10SM SCT050 21/08 A3010' },
    });

    await user.click(screen.getByTestId('convert-button'));

    await waitFor(() => {
      expect(mockConvertMetarToIwxxm).toHaveBeenCalledTimes(1);
    });

    expect(mockConvertMetarToIwxxm).toHaveBeenCalledWith(
      expect.objectContaining({
        iwxxmVersion: '2025-2',
      }),
    );
  });

  it('hydrates stored session IWXXM line for non-CA profiles', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <FileConverter
        {...defaultProps}
        loadedWorkSession={
          {
            id: 'sess-2023',
            status: 'wip',
            conversion_params: {
              product: 'METAR',
              profile: 'ICAO_2025',
              iwxxm_version: '2023-1',
            },
          } as any
        }
      />,
    );

    await openExpandedParameters(user);
    const iwxxmVersion = container.querySelector(
      '#param-iwxxm-version',
    ) as HTMLSelectElement;
    expect(iwxxmVersion.value).toBe('2023-1');
  });

  it('coerces dropped national session profiles to the ICAO IWXXM matrix', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <FileConverter
        {...defaultProps}
        loadedWorkSession={
          {
            id: 'sess-ca',
            status: 'wip',
            conversion_params: {
              product: 'METAR',
              profile: 'CA_ECCC',
              iwxxm_version: '2025-2',
            },
          } as any
        }
      />,
    );

    await openExpandedParameters(user);
    const iwxxmVersion = container.querySelector(
      '#param-iwxxm-version',
    ) as HTMLSelectElement;
    // FR-020 / M1: CA_ECCC dropped; session falls back to ICAO pin options.
    expect(iwxxmVersion.value).toBe('2025-2');
  });

  it('hydrates camelCase stored session IWXXM line for non-CA profiles', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <FileConverter
        {...defaultProps}
        loadedWorkSession={
          {
            id: 'sess-camel',
            status: 'wip',
            conversion_params: {
              product: 'METAR',
              profile: 'ICAO_2025',
              iwxxmVersion: '2023-1',
            },
          } as any
        }
      />,
    );

    await openExpandedParameters(user);
    const iwxxmVersion = container.querySelector(
      '#param-iwxxm-version',
    ) as HTMLSelectElement;
    expect(iwxxmVersion.value).toBe('2023-1');
  });
});
