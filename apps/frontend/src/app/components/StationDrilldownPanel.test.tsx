/**
 * Station drill-down panel — evolve-auto matrix (F37/F9/F39).
 */

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { LivePlace } from '@/models/liveMap';
import { StationDrilldownPanel } from './StationDrilldownPanel';

vi.mock('@/utils/stationHealthApi', () => ({
  fetchStationHealthDetail: vi.fn(),
}));

vi.mock('@/hooks/useLiveMapStationDecode', () => ({
  useLiveMapStationDecode: () => ({
    loading: false,
    error: null,
    result: {
      segments: [{ start: 0, end: 4, code: 'METAR', explanation: 'Aviation routine' }],
      residuals: [],
      summary: 'Routine METAR at KJFK.',
    },
  }),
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
    expect(screen.getByTestId('live-map-drill-metar')).toBeInTheDocument();
    expect(screen.getByTestId('live-map-drill-taf')).toBeInTheDocument();
    expect(screen.getByTestId('live-map-drill-trend-differs')).toBeInTheDocument();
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

  it('empty station: missing METAR shows empty copy', async () => {
    const onlyTaf = cluster();
    onlyTaf.members = onlyTaf.members.filter((m) => m.product === 'taf');
    render(<StationDrilldownPanel cluster={onlyTaf} />);
    await waitFor(() =>
      expect(screen.getByTestId('live-map-drill-metar')).toBeInTheDocument(),
    );
    expect(screen.getByTestId('live-map-drill-metar')).toHaveTextContent(/No report/);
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
  });
});
