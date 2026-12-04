/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Focused tests for FileConverterSetup — Preferences link, report variant,
 * and the hidden country preset select.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FileConverterSetup } from './FileConverterSetup';
import { initialConversionParams } from '@/utils/fileConverterParams';
import { libraryResetForProfile } from '@/utils/profileLibraryReset';

vi.mock('/utils/supabase/logout', () => ({
  signOutWithScope: vi.fn().mockResolvedValue(true),
}));

/**
 *
 */
function setup(overrides: Record<string, unknown> = {}) {
  const setConversionParams = vi.fn();
  const onOpenPreferences = vi.fn();
  const props = {
    activeReportVariant: '',
    applyWmoLibraryDefaultsSync: vi.fn(),
    caProfileBlocked: false,
    calmProfileLabel: 'ICAO',
    conversionParams: initialConversionParams(),
    inputMode: 'single',
    isReadOnly: false,
    onOpenCatalog: vi.fn(),
    onOpenPreferences,
    reportVariantOptions: [],
    setConversionParams,
    setProfileDrawerOpen: vi.fn(),
    ...overrides,
  };
  render(<FileConverterSetup {...(props as any)} />);
  return { props, setConversionParams, onOpenPreferences };
}

/** Run the functional updater passed to a ``setConversionParams`` spy. */
function applyUpdater(spy: ReturnType<typeof vi.fn>, prev: unknown) {
  const updater = spy.mock.calls[0]![0] as (p: unknown) => unknown;
  return updater(prev);
}

describe('FileConverterSetup', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('links to Preferences for conversion step libraries (TC-PREF-TAB-007)', async () => {
    const user = userEvent.setup();
    const { onOpenPreferences } = setup();
    expect(screen.getByTestId('convert-advanced-engines')).toHaveTextContent(
      /preferences/i,
    );
    expect(screen.queryByTestId('library-pickers-bar')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('convert-open-preferences-steps'));
    expect(onOpenPreferences).toHaveBeenCalledTimes(1);
  });

  it('disables the Preferences steps link when read-only', () => {
    setup({ isReadOnly: true });
    expect(screen.getByTestId('convert-open-preferences-steps')).toBeDisabled();
  });

  it('updates reportVariant from the Report variant select', () => {
    const { props, setConversionParams } = setup({
      reportVariantOptions: [
        { tac_lead: 'METAR', api_product: 'METAR', iwxxm_root: 'iwxxm:METAR' },
        {
          tac_lead: 'LWIS',
          api_product: 'METAR',
          iwxxm_root: 'iwxxm-ca:LWIS',
          minimal_observation: true,
        },
      ],
    });
    let next: any;
    setConversionParams.mockImplementation((updater: (p: unknown) => unknown) => {
      next = updater(props.conversionParams);
    });
    fireEvent.change(screen.getByTestId('report-variant-select'), {
      target: { value: 'LWIS' },
    });
    expect(next.reportVariant).toBe('LWIS');
    expect(screen.getByText('LWIS (minimal)')).toBeInTheDocument();
  });

  it('applies a country preset and ignores the custom (empty) choice', () => {
    const { props, setConversionParams } = setup({
      conversionParams: {
        ...initialConversionParams(),
        tacValidationLibraryId: 'LIB.TAC_VALIDATION.CUSTOM',
      },
    });
    const select = screen.getByTestId('country-preset-select');
    fireEvent.change(select, { target: { value: 'ICAO_2025' } });
    expect(setConversionParams).toHaveBeenCalledTimes(1);
    const next = applyUpdater(setConversionParams, props.conversionParams) as any;
    expect(next.profile).toBe('ICAO_2025');
    expect(next.reportVariant).toBe('');
    expect(next.tacValidationLibraryId).toBe(
      libraryResetForProfile('ICAO_2025').libraryIds.tacValidationLibraryId,
    );
  });

  it('does not change params when the country preset select picks Custom', () => {
    const { setConversionParams } = setup();
    fireEvent.change(screen.getByTestId('country-preset-select'), {
      target: { value: '' },
    });
    expect(setConversionParams).not.toHaveBeenCalled();
  });
});
