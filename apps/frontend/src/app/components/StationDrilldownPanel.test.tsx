/**
 * Station drill-down panel — evolve-auto matrix (F37/F9/F39).
 */

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { LivePlace } from '@/models/liveMap';
import type { LiveMapDecodeState } from '@/hooks/useLiveMapStationDecode';
import { StationDrilldownPanel } from './StationDrilldownPanel';

vi.mock('@/utils/stationHealthApi', () => ({
  fetchStationHealthDetail: vi.fn(),
}));

const decodeMock = vi.hoisted(() =>
  vi.fn(
    (_tac?: string, _product?: string, _enabled?: boolean): LiveMapDecodeState => ({
      loading: false,
      error: null,
      result: {
        product: 'metar',
        segments: [
          { start: 0, end: 4, code: 'METAR', explanation: 'Aviation routine' },
        ],
        residuals: [{ start: 10, end: 14, text: 'NOSIG' }],
        summary: 'Routine METAR at KJFK.',
      },
    }),
  ),
);

vi.mock('@/hooks/useLiveMapStationDecode', () => ({
  useLiveMapStationDecode: (
    tac: string | undefined,
    product: string | undefined,
    enabled: boolean,
  ) => decodeMock(tac, product, enabled),
}));

import { fetchStationHealthDetail } from '@/utils/stationHealthApi';

const mockedHealth = vi.mocked(fetchStationHealthDetail);

function cluster(): {
  stationKey: string;
  latitude: number;
  longitude: number;
  members: LivePlace[];
} {
  return {
    stationKey: 'KJFK',
    latitude: 40.6,
    longitude: -73.7,
    members: [
      {
        place_key: 'KJFK',
        product: 'metar',
        latitude: 40.6,
        longitude: -73.7,
        reports: [
          {
            tac: 'METAR KJFK 121200Z 31015KT TREND NOSIG =',
            observed_at: '2026-01-01T12:00:00Z',
          },
        ],
      },
      {
        place_key: 'KJFK',
        product: 'taf',
        latitude: 40.6,
        longitude: -73.7,
        reports: [
          {
            tac: 'TAF KJFK 121100Z 1212/1312 FM1200 BECMG 1416 02010KT =',
            observed_at: '2026-01-01T11:00:00Z',
          },
        ],
      },
    ],
  };
}

describe('StationDrilldownPanel matrix', () => {
  beforeEach(() => {
    decodeMock.mockImplementation(
      (_tac?: string, _product?: string, _enabled?: boolean): LiveMapDecodeState => ({
        loading: false,
        error: null,
        result: {
          product: 'metar',
          segments: [
            { start: 0, end: 4, code: 'METAR', explanation: 'Aviation routine' },
          ],
          residuals: [{ start: 10, end: 14, text: 'NOSIG' }],
          summary: 'Routine METAR at KJFK.',
        },
      }),
    );
    mockedHealth.mockResolvedValue({
      icao: 'KJFK',
      wmo_region: 'IV',
      record_count: 1,
      windows: {
        '6h': {
          overall_grade: 'A',
          overall_score: 95,
          tier1_dimensions: [
            {
              id: 't1',
              label: 'T',
              band: 'ok',
              numerator: 1,
              denominator: 1,
              source: 'x',
            },
          ],
        },
      },
    });
  });

  it('success: renders METAR/TAF/trend and ICAO header', async () => {
    render(<StationDrilldownPanel cluster={cluster()} />);
    await waitFor(() => {
      expect(screen.getByTestId('live-map-station-icao')).toHaveTextContent('KJFK');
    });
    expect(screen.getByTestId('live-map-station-name')).toBeInTheDocument();
    expect(screen.getByTestId('live-map-drill-metar')).toBeInTheDocument();
    expect(screen.getByTestId('live-map-drill-taf')).toBeInTheDocument();
    expect(screen.getByTestId('live-map-drill-trend-differs')).toBeInTheDocument();
  });

  it('failure: decode error renders in panel', async () => {
    decodeMock.mockImplementation(
      (): LiveMapDecodeState => ({
        loading: false,
        error: 'Decode failed',
        result: null,
      }),
    );
    const user = userEvent.setup();
    render(<StationDrilldownPanel cluster={cluster()} />);
    await user.click(await screen.findByTestId('live-map-drill-metar-decode'));
    expect(await screen.findByText('Decode failed')).toBeInTheDocument();
  });

  it('success: decode renders after operator opens decoder', async () => {
    const user = userEvent.setup();
    render(<StationDrilldownPanel cluster={cluster()} />);
    await waitFor(() =>
      expect(screen.getByTestId('live-map-drill-metar')).toBeInTheDocument(),
    );
    await user.click(screen.getByTestId('live-map-drill-metar-decode'));
    expect(await screen.findByTestId('live-map-drill-decode')).toBeInTheDocument();
  });

  it('validation: omits observed-at line when timestamp absent', async () => {
    const noTime = cluster();
    noTime.members = noTime.members.map((member) =>
      member.product === 'metar'
        ? {
            ...member,
            reports: [{ tac: 'METAR KJFK 121200Z', observed_at: '' }],
          }
        : member,
    );
    render(<StationDrilldownPanel cluster={noTime} />);
    await waitFor(() =>
      expect(screen.getByTestId('live-map-drill-metar')).toBeInTheDocument(),
    );
    expect(screen.getByTestId('live-map-drill-metar')).not.toHaveTextContent('2026');
  });

  it('validation: unknown ICAO omits airport name row', async () => {
    const unknown = cluster();
    unknown.stationKey = 'ZZZZ';
    unknown.members = unknown.members.map((m) => ({ ...m, place_key: 'ZZZZ' }));
    render(<StationDrilldownPanel cluster={unknown} />);
    await waitFor(() =>
      expect(screen.getByTestId('live-map-station-icao')).toHaveTextContent('ZZZZ'),
    );
    expect(screen.queryByTestId('live-map-station-name')).not.toBeInTheDocument();
  });

  it('empty station: missing METAR shows empty copy', async () => {
    const onlyTaf = cluster();
    onlyTaf.members = onlyTaf.members.filter((m) => m.product === 'taf');
    render(<StationDrilldownPanel cluster={onlyTaf} />);
    await waitFor(() =>
      expect(screen.getByTestId('live-map-drill-metar')).toBeInTheDocument(),
    );
    expect(screen.getByTestId('live-map-drill-metar')).toHaveTextContent(/No report/);
  });

  it('health absent: grade B hides flag', async () => {
    mockedHealth.mockResolvedValueOnce({
      icao: 'KJFK',
      wmo_region: 'IV',
      record_count: 1,
      windows: {
        '6h': { overall_grade: 'B', overall_score: 85, tier1_dimensions: [] },
      },
    });
    render(<StationDrilldownPanel cluster={cluster()} />);
    await waitFor(() =>
      expect(screen.getByTestId('live-map-station-health-ok')).toBeInTheDocument(),
    );
  });

  it('health: uses non-6h window when 6h absent', async () => {
    mockedHealth.mockResolvedValueOnce({
      icao: 'KJFK',
      wmo_region: 'IV',
      record_count: 1,
      windows: {
        '24h': { overall_grade: 'C', overall_score: 50, tier1_dimensions: [] },
      },
    });
    render(<StationDrilldownPanel cluster={cluster()} />);
    await waitFor(() =>
      expect(screen.getByTestId('live-map-station-health-flag')).toBeInTheDocument(),
    );
  });

  it('health absent: grade A hides flag', async () => {
    render(<StationDrilldownPanel cluster={cluster()} />);
    await waitFor(() =>
      expect(screen.getByTestId('live-map-station-health-ok')).toBeInTheDocument(),
    );
    expect(
      screen.queryByTestId('live-map-station-health-flag'),
    ).not.toBeInTheDocument();
  });

  it('health present: low grade without navigation omits link', async () => {
    mockedHealth.mockResolvedValueOnce({
      icao: 'KJFK',
      wmo_region: 'IV',
      record_count: 1,
      windows: {
        '6h': { overall_grade: 'D', overall_score: 40, tier1_dimensions: [] },
      },
    });
    render(<StationDrilldownPanel cluster={cluster()} />);
    await waitFor(() =>
      expect(screen.getByTestId('live-map-station-health-flag')).toBeInTheDocument(),
    );
    expect(
      screen.queryByTestId('live-map-station-health-link'),
    ).not.toBeInTheDocument();
  });

  it('health present: low grade shows flag and link', async () => {
    mockedHealth.mockResolvedValueOnce({
      icao: 'KJFK',
      wmo_region: 'IV',
      record_count: 1,
      windows: {
        '6h': { overall_grade: 'D', overall_score: 40, tier1_dimensions: [] },
      },
    });
    const onHealth = vi.fn();
    render(
      <StationDrilldownPanel cluster={cluster()} onOpenStationHealth={onHealth} />,
    );
    await waitFor(() =>
      expect(screen.getByTestId('live-map-station-health-flag')).toBeInTheDocument(),
    );
    await userEvent.setup().click(screen.getByTestId('live-map-station-health-link'));
    expect(onHealth).toHaveBeenCalledWith('KJFK');
  });

  it('mutation: send to converter invokes onLoad', async () => {
    const onLoad = vi.fn();
    const user = userEvent.setup();
    render(<StationDrilldownPanel cluster={cluster()} onLoad={onLoad} />);
    await waitFor(() =>
      expect(screen.getByTestId('live-map-drill-metar-send')).toBeInTheDocument(),
    );
    await user.click(screen.getByTestId('live-map-drill-metar-send'));
    expect(onLoad).toHaveBeenCalledWith(expect.stringContaining('METAR KJFK'));
  });

  it('failure: health fetch fail omits concern flag gracefully', async () => {
    mockedHealth.mockRejectedValueOnce(new Error('network'));
    render(<StationDrilldownPanel cluster={cluster()} />);
    await waitFor(() =>
      expect(screen.getByTestId('live-map-station-drilldown')).toBeInTheDocument(),
    );
    expect(
      screen.queryByTestId('live-map-station-health-flag'),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId('live-map-station-health-ok')).not.toBeInTheDocument();
  });

  it('validation: missing health windows show ok copy when fetch succeeds', async () => {
    mockedHealth.mockResolvedValueOnce({
      icao: 'KJFK',
      wmo_region: 'IV',
      record_count: 0,
      windows: undefined,
    } as Awaited<ReturnType<typeof fetchStationHealthDetail>>);
    render(<StationDrilldownPanel cluster={cluster()} />);
    await waitFor(() =>
      expect(screen.getByTestId('live-map-station-health-ok')).toBeInTheDocument(),
    );
  });

  it('validation: empty health windows show ok copy when fetch succeeds', async () => {
    mockedHealth.mockResolvedValueOnce({
      icao: 'KJFK',
      wmo_region: 'IV',
      record_count: 0,
      windows: {},
    });
    render(<StationDrilldownPanel cluster={cluster()} />);
    await waitFor(() =>
      expect(screen.getByTestId('live-map-station-health-ok')).toBeInTheDocument(),
    );
  });

  it('validation: tier-1 concern without grade still surfaces flag', async () => {
    mockedHealth.mockResolvedValueOnce({
      icao: 'KJFK',
      wmo_region: 'IV',
      record_count: 1,
      windows: {
        '6h': {
          overall_grade: undefined,
          overall_score: 0,
          tier1_dimensions: [
            {
              id: 't',
              label: 'T',
              band: 'concern',
              numerator: 0,
              denominator: 1,
              source: 'x',
            },
          ],
        },
      },
    } as unknown as Awaited<ReturnType<typeof fetchStationHealthDetail>>);
    render(<StationDrilldownPanel cluster={cluster()} />);
    await waitFor(() =>
      expect(screen.getByTestId('live-map-station-health-flag')).toHaveTextContent(
        'grade —',
      ),
    );
  });

  it('validation: METAR TREND without TAF shows dash outlook', async () => {
    const metarOnly = cluster();
    metarOnly.members = metarOnly.members.filter((m) => m.product === 'metar');
    render(<StationDrilldownPanel cluster={metarOnly} />);
    await waitFor(() =>
      expect(screen.getByTestId('live-map-drill-trend-taf')).toHaveTextContent('—'),
    );
    expect(
      screen.queryByTestId('live-map-drill-trend-differs'),
    ).not.toBeInTheDocument();
  });

  it('mutation: SPECI rows decode and send', async () => {
    const onLoad = vi.fn();
    const user = userEvent.setup();
    const withSpeci = cluster();
    withSpeci.members.push({
      place_key: 'KJFK',
      product: 'speci',
      latitude: 40.6,
      longitude: -73.7,
      reports: [
        {
          tac: 'SPECI KJFK 121300Z 32020KT =',
          observed_at: '2026-01-01T13:00:00Z',
        },
      ],
    });
    render(<StationDrilldownPanel cluster={withSpeci} onLoad={onLoad} />);
    await waitFor(() =>
      expect(screen.getByTestId('live-map-drill-speci-decode')).toBeInTheDocument(),
    );
    await user.click(screen.getByTestId('live-map-drill-speci-decode'));
    expect(await screen.findByTestId('live-map-drill-decode')).toBeInTheDocument();
    await user.click(screen.getByTestId('live-map-drill-speci-send'));
    expect(onLoad).toHaveBeenCalledWith(expect.stringContaining('SPECI'));
  });

  it('validation: empty trend section when METAR has no TREND group', async () => {
    const noTrend = cluster();
    noTrend.members = noTrend.members
      .filter((m) => m.product !== 'taf')
      .map((member) =>
        member.product === 'metar'
          ? {
              ...member,
              reports: [
                {
                  tac: 'METAR KJFK 121200Z 31015KT 9999 BKN030',
                  observed_at: '2026-01-01T12:00:00Z',
                },
              ],
            }
          : member,
      );
    render(<StationDrilldownPanel cluster={noTrend} layout="stack" />);
    await waitFor(() =>
      expect(screen.getByTestId('live-map-drill-trend')).toHaveTextContent(/No report/),
    );
  });

  it('success: TAF decode section opens', async () => {
    const user = userEvent.setup();
    render(<StationDrilldownPanel cluster={cluster()} />);
    await waitFor(() =>
      expect(screen.getByTestId('live-map-drill-taf-decode')).toBeInTheDocument(),
    );
    await user.click(screen.getByTestId('live-map-drill-taf-decode'));
    expect(await screen.findByTestId('live-map-drill-decode')).toBeInTheDocument();
  });
});
