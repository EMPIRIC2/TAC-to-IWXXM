/**
 * Station drill-down panel — dense card (UX-2026-12-08) (F37/F9/F39).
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

describe('StationDrilldownPanel dense card', () => {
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

  it('dense card: key grid, chips, action row with close (UX-2026-12-08)', async () => {
    const onLoad = vi.fn();
    const onClose = vi.fn();
    const onOpenStationHealth = vi.fn();
    const user = userEvent.setup();
    mockedHealth.mockResolvedValue({
      icao: 'KJFK',
      wmo_region: 'IV',
      record_count: 1,
      windows: {
        '6h': {
          overall_grade: 'C',
          overall_score: 60,
          tier1_dimensions: [
            {
              id: 'metar_availability',
              label: 'METAR availability',
              band: 'concern',
              numerator: 4,
              denominator: 6,
              source: 'x',
            },
          ],
        },
      },
    });
    render(
      <StationDrilldownPanel
        cluster={cluster()}
        onLoad={onLoad}
        onClose={onClose}
        onOpenStationHealth={onOpenStationHealth}
      />,
    );
    expect(screen.getByTestId('live-map-station-key-wind')).toHaveTextContent(
      'NW 15 kt',
    );
    expect(screen.getByTestId('live-map-station-key-trend')).toHaveTextContent(
      'No significant change',
    );
    await waitFor(() =>
      expect(screen.getByTestId('live-map-station-chip-slots')).toHaveTextContent(
        '4/6',
      ),
    );
    expect(screen.getByTestId('live-map-station-chip-trend')).toBeInTheDocument();
    expect(screen.getByTestId('live-map-drill-metar-tac')).toHaveTextContent(
      'METAR KJFK',
    );
    await user.click(screen.getByTestId('live-map-station-action-send'));
    expect(onLoad).toHaveBeenCalledWith(expect.stringContaining('METAR KJFK'));
    await user.click(screen.getByTestId('live-map-station-action-decode'));
    expect(screen.getByTestId('live-map-drill-decode')).toBeInTheDocument();
    await user.click(screen.getByTestId('live-map-station-action-health'));
    expect(onOpenStationHealth).toHaveBeenCalledWith('KJFK');
    await user.click(screen.getByTestId('live-map-station-action-close'));
    expect(onClose).toHaveBeenCalled();
  });

  it('dense card: SPECI drives the key grid and the Decode action', async () => {
    const user = userEvent.setup();
    const base = cluster();
    base.members.push({
      place_key: 'KJFK',
      product: 'speci',
      latitude: 40.6,
      longitude: -73.7,
      reports: [
        {
          tac: 'SPECI KJFK 121230Z 27025G40KT 2000 TSRA BKN008 20/18 Q1005',
          observed_at: '2026-01-01T12:30:00Z',
        },
      ],
    });
    render(<StationDrilldownPanel cluster={base} />);
    expect(screen.getByTestId('live-map-station-key-wind')).toHaveTextContent(
      'W 25 kt, gusts 40',
    );
    expect(screen.getByTestId('live-map-station-chip-speci')).toHaveTextContent(
      'SPECI',
    );
    expect(
      screen.queryByTestId('live-map-station-action-close'),
    ).not.toBeInTheDocument();
    await user.click(screen.getByTestId('live-map-station-action-decode'));
    expect(decodeMock).toHaveBeenLastCalledWith(
      expect.stringContaining('SPECI KJFK'),
      'speci',
      true,
    );
    await user.click(screen.getByTestId('live-map-station-action-send'));
  });

  it('dense card: no observation disables the actions and hides chips', async () => {
    const empty = { ...cluster(), members: [] };
    render(<StationDrilldownPanel cluster={empty} />);
    await waitFor(() =>
      expect(screen.getByTestId('live-map-station-actions')).toBeInTheDocument(),
    );
    expect(screen.getByTestId('live-map-station-action-decode')).toBeDisabled();
    expect(screen.queryByTestId('live-map-station-chips')).not.toBeInTheDocument();
    expect(screen.getByTestId('live-map-station-key-obs')).toHaveTextContent('\u2014');
  });
});
