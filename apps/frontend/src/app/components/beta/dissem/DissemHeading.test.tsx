/**
 * Dissemination step 2: heading auto, override, missing and invalid parts,
 * reset, and the station defaults table.
 * [Corpus: tests] [Corpus: fr FR-090..FR-097]
 */

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { BetaApiError } from '@/utils/betaApi';
import * as api from '@/utils/disseminationApi';
import { DEFAULTS, HEADING, setupDissemMocks } from '@/test/dissemFixtures';
import { DisseminationPage } from './DisseminationPage';

vi.mock('@/utils/disseminationApi');

/**
 * Render and open step 2.
 *
 * @returns User event
 */
async function openStep2() {
  const user = userEvent.setup();
  render(<DisseminationPage onNavigate={vi.fn()} accessToken="tok" />);
  await user.click(await screen.findByTestId('dissem-next-2'));
  return user;
}

describe('Dissemination heading', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupDissemMocks();
  });

  it('shows the built heading with Auto tags', async () => {
    let done: (value: api.HeadingResult) => void = () => undefined;
    vi.mocked(api.buildHeading).mockReturnValueOnce(
      new Promise((resolve) => {
        done = resolve;
      }),
    );
    await openStep2();
    expect(screen.getByTestId('dissem-heading-loading')).toBeInTheDocument();
    done(HEADING);
    await waitFor(() =>
      expect(screen.getByTestId('dissem-heading-tac')).toHaveTextContent(
        'SATD31 TTPP 111800',
      ),
    );
    expect(screen.getByTestId('dissem-heading-iwxxm')).toHaveTextContent(
      'LATD31 TTPP 111800',
    );
    expect(screen.getByTestId('dissem-h-t1t2-tag')).toHaveTextContent('Auto');
    expect(screen.getByTestId('dissem-h-bbb-tag')).toHaveTextContent('Optional');
    expect(screen.getByTestId('dissem-step2')).toHaveTextContent('SATD31 TTPP 111800');
    expect(api.buildHeading).toHaveBeenCalledWith(
      'tok',
      [{ product: 'METAR', tac: expect.stringContaining('TTPP 111800Z') }],
      expect.any(AbortSignal),
    );
    await waitFor(() => expect(api.checkHeading).toHaveBeenCalled());
  });

  it('marks a changed part as overridden and resets it', async () => {
    const user = await openStep2();
    await waitFor(() =>
      expect(screen.getByTestId('dissem-heading-iwxxm')).toHaveTextContent(
        'LATD31 TTPP 111800',
      ),
    );
    const area = screen.getByTestId('dissem-h-a1a2');
    await user.clear(area);
    await user.type(area, 'tt');
    expect(screen.getByTestId('dissem-h-a1a2-tag')).toHaveTextContent('Overridden');
    expect(screen.getByTestId('dissem-h-a1a2-box')).toHaveClass('bp-fld--over');
    expect(
      screen.getByTestId('dissem-heading-tac').querySelector('[data-over="true"]'),
    ).toHaveTextContent('TT');
    expect(screen.getByTestId('dissem-step2')).toHaveTextContent(
      'SATT31 TTPP 111800 · 1 override',
    );
    await user.clear(screen.getByTestId('dissem-h-ii'));
    await user.type(screen.getByTestId('dissem-h-ii'), '32');
    expect(screen.getByTestId('dissem-step2')).toHaveTextContent('· 2 overrides');
    await user.selectOptions(screen.getByTestId('dissem-h-bbb'), 'CCA');
    expect(screen.getByTestId('dissem-heading-tac')).toHaveTextContent(
      'SATT32 TTPP 111800 CCA',
    );
    await user.click(screen.getByTestId('dissem-reset'));
    expect(screen.getByTestId('dissem-h-a1a2')).toHaveValue('TD');
    expect(screen.getByTestId('dissem-h-a1a2-tag')).toHaveTextContent('Auto');
    await user.click(screen.getByTestId('dissem-next-3'));
    expect(screen.getByTestId('dissem-step3-toggle')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    await user.click(screen.getByTestId('dissem-step2-toggle'));
    expect(screen.getByTestId('dissem-step2-toggle')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('shows missing parts and check errors', async () => {
    vi.mocked(api.buildHeading).mockResolvedValue({
      ...HEADING,
      a1a2: null,
      ii: null,
      auto: ['t1t2', 'cccc', 'yygggg'],
      missing: ['a1a2', 'ii'],
      heading_tac: null,
      heading_iwxxm: null,
    });
    vi.mocked(api.checkHeading).mockResolvedValue({
      valid: false,
      errors: { a1a2: 'Fill in this field.', yygggg: 'Hour must be 00 to 23.' },
    });
    const user = await openStep2();
    await waitFor(() => expect(api.checkHeading).toHaveBeenCalled());
    // 10: nothing is red on first open.
    expect(screen.queryByTestId('dissem-h-ii-err')).not.toBeInTheDocument();
    expect(screen.queryByTestId('dissem-h-yygggg-err')).not.toBeInTheDocument();
    expect(screen.getByTestId('dissem-h-ii')).not.toHaveAttribute('aria-invalid');
    await user.click(screen.getByTestId('dissem-h-ii'));
    await user.tab();
    expect(await screen.findByTestId('dissem-h-ii-err')).toHaveTextContent(
      'Fill in this field.',
    );
    expect(screen.queryByTestId('dissem-h-yygggg-err')).not.toBeInTheDocument();
    expect(screen.queryByTestId('dissem-h-ii-tag')).not.toBeInTheDocument();
    expect(screen.getByTestId('dissem-h-ii')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByTestId('dissem-heading-tac')).toHaveTextContent(
      'SA---- TTPP 111800',
    );
    expect(screen.getByTestId('dissem-step2')).toHaveTextContent(
      'Fill in the missing parts.',
    );
    await user.click(screen.getByTestId('dissem-next-3'));
    await user.click(screen.getByTestId('dissem-step2-toggle'));
    expect(await screen.findByTestId('dissem-h-yygggg-err')).toHaveTextContent(
      'Hour must be 00 to 23.',
    );
    await user.click(screen.getByTestId('dissem-reset'));
    expect(screen.queryByTestId('dissem-h-yygggg-err')).not.toBeInTheDocument();
  });

  it('keeps the old errors when the check fails, and shows a builder error', async () => {
    vi.mocked(api.checkHeading).mockRejectedValue(new Error('down'));
    vi.mocked(api.buildHeading).mockRejectedValue(
      new BetaApiError(422, 'Use a METAR, SPECI or TAF.'),
    );
    await openStep2();
    expect(await screen.findByTestId('dissem-heading-error')).toHaveTextContent(
      'Use a METAR, SPECI or TAF.',
    );
    expect(screen.getByTestId('dissem-heading-iwxxm')).toHaveTextContent(
      '------ ---- ------',
    );
  });

  it('runs the check after an edit and ignores a failed check', async () => {
    vi.mocked(api.checkHeading).mockRejectedValue(new Error('down'));
    const user = await openStep2();
    await waitFor(() =>
      expect(screen.getByTestId('dissem-heading-iwxxm')).toHaveTextContent(
        'LATD31 TTPP 111800',
      ),
    );
    await user.type(screen.getByTestId('dissem-h-t1t2'), 'X');
    await waitFor(() => expect(api.checkHeading).toHaveBeenCalled());
    expect(screen.getByTestId('dissem-heading-iwxxm')).toHaveTextContent('--TD31');
  });

  it('edits, checks and saves a station default', async () => {
    vi.mocked(api.listStationDefaults).mockResolvedValue([
      DEFAULTS[0]!,
      {
        icao: 'TBPB',
        metar_ttaaii: null,
        taf_ttaaii: null,
        cccc: null,
        updated_at: null,
      },
    ]);
    vi.mocked(api.saveStationDefault).mockResolvedValue({
      ...DEFAULTS[0]!,
      metar_ttaaii: 'SATD32',
      updated_at: '2026-12-19T00:00:00Z',
    });
    const user = await openStep2();
    const panel = screen.getByTestId('dissem-defaults');
    expect(within(panel).getByTestId('dissem-defaults-count')).toHaveTextContent(
      '2 stations',
    );
    await user.click(screen.getByTestId('dissem-defaults-toggle'));
    expect(within(panel).getByTestId('dissem-def-TTPP')).toHaveTextContent(
      '2026-12-18',
    );
    await user.click(screen.getByTestId('dissem-def-TTPP-edit'));
    const metar = screen.getByTestId('dissem-def-TTPP-metar');
    await user.clear(metar);
    await user.type(metar, 'xx');
    await user.clear(screen.getByTestId('dissem-def-TTPP-taf'));
    await user.type(screen.getByTestId('dissem-def-TTPP-taf'), 'SA');
    await user.clear(screen.getByTestId('dissem-def-TTPP-cccc'));
    await user.type(screen.getByTestId('dissem-def-TTPP-cccc'), '1');
    await user.click(screen.getByTestId('dissem-def-TTPP-save'));
    expect(screen.getByTestId('dissem-def-TTPP-metar-err')).toHaveTextContent('Use SA');
    expect(screen.getByTestId('dissem-def-TTPP-taf-err')).toHaveTextContent(
      'Use FT or FC',
    );
    expect(screen.getByTestId('dissem-def-TTPP-cccc-err')).toHaveTextContent(
      'Use four letters.',
    );
    expect(api.saveStationDefault).not.toHaveBeenCalled();
    await user.clear(metar);
    await user.type(metar, 'satd32');
    await user.clear(screen.getByTestId('dissem-def-TTPP-taf'));
    await user.clear(screen.getByTestId('dissem-def-TTPP-cccc'));
    await user.type(screen.getByTestId('dissem-def-TTPP-cccc'), 'TTPP');
    await user.click(screen.getByTestId('dissem-def-TTPP-save'));
    expect(await screen.findByTestId('dissem-defaults-status')).toHaveTextContent(
      'Station defaults saved.',
    );
    expect(api.saveStationDefault).toHaveBeenCalledWith('tok', 'TTPP', {
      metar_ttaaii: 'SATD32',
      taf_ttaaii: null,
      cccc: 'TTPP',
    });
    expect(screen.getByTestId('dissem-def-TTPP')).toHaveTextContent('SATD32');
    await waitFor(() => expect(api.buildHeading).toHaveBeenCalledTimes(2));
  });

  it('lists chosen stations without defaults, shows save errors and cancels', async () => {
    vi.mocked(api.listStationDefaults).mockResolvedValue([]);
    vi.mocked(api.saveStationDefault).mockRejectedValue(
      new BetaApiError(409, 'You can keep at most 200 stations.'),
    );
    const user = await openStep2();
    await user.click(screen.getByTestId('dissem-defaults-toggle'));
    const row = screen.getByTestId('dissem-def-TTPP');
    expect(row).toHaveTextContent('Not set');
    await user.click(screen.getByTestId('dissem-def-TTPP-edit'));
    expect(screen.getByTestId('dissem-def-TTPP-metar')).toHaveValue('');
    await user.click(screen.getByTestId('dissem-def-TTPP-save'));
    expect(await screen.findByTestId('dissem-defaults-error')).toHaveTextContent(
      'at most 200 stations',
    );
    await user.click(screen.getByTestId('dissem-def-TTPP-cancel'));
    expect(screen.getByTestId('dissem-def-TTPP-edit')).toBeInTheDocument();
  });

  it('adds a newly saved station row', async () => {
    vi.mocked(api.listStationDefaults).mockResolvedValue([]);
    vi.mocked(api.saveStationDefault).mockResolvedValue(DEFAULTS[0]!);
    const user = await openStep2();
    await user.click(screen.getByTestId('dissem-defaults-toggle'));
    expect(screen.getByTestId('dissem-defaults-count')).toHaveTextContent('1 station');
    await user.click(screen.getByTestId('dissem-def-TTPP-edit'));
    await user.click(screen.getByTestId('dissem-def-TTPP-save'));
    expect(await screen.findByTestId('dissem-defaults-status')).toBeInTheDocument();
    expect(screen.getByTestId('dissem-def-TTPP')).toHaveTextContent('SATD31');
  });
});
