/**
 * LiveWorldMapView presentational branches (stations / annex3 / overlays / temps).
 */

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { LivePlace } from '@/models/liveMap';
import { buildStationRows } from '@/utils/liveMapStationRows';
import { LiveWorldMapView } from './LiveWorldMapView';

const station: LivePlace = {
  place_key: 'TTPP',
  product: 'metar',
  latitude: 10.6,
  longitude: -61.3,
  geometry: { kind: 'point' },
  reports: [
    {
      observed_at: new Date().toISOString(),
      tac: 'METAR TTPP 081200Z 09012KT 9999 FEW018 28/24 Q1012 NOSIG=',
    },
  ],
};

function baseProps(overrides: Record<string, unknown> = {}) {
  return {
    host: { current: null },
    displayMode: 'stations' as const,
    setDisplayMode: vi.fn(),
    off: new Set<string>(),
    setOff: vi.fn(),
    country: 'all',
    setCountry: vi.fn(),
    region: 'all',
    setRegion: vi.fn(),
    timePreset: 'latest',
    setTimePreset: vi.fn(),
    phenomena: new Set<string>(),
    setPhenomena: vi.fn(),
    tacOverlays: { wind: true, visibility: true, clouds: true, precip: true },
    setTacOverlays: vi.fn(),
    activeOnly: false,
    setActiveTouched: vi.fn(),
    setActiveOnlyManual: vi.fn(),
    overlayScale: 1,
    setOverlayScale: vi.fn(),
    tempUnit: 'C' as const,
    setTempUnit: vi.fn(),
    stationsMode: true,
    annex3Mode: false,
    overlaysMode: false,
    temperaturesMode: false,
    countries: ['United States'],
    visible: [],
    message: '',
    status: '12 reports',
    ...overrides,
  };
}

describe('LiveWorldMapView', () => {
  it('renders stations area layer toggles', async () => {
    const setOff = vi.fn();
    const user = userEvent.setup();
    render(
      <LiveWorldMapView
        {...baseProps({
          setOff,
          off: new Set<string>(),
        })}
      />,
    );
    expect(screen.getByTestId('live-map-stations-area-layers')).toBeInTheDocument();
    await user.click(screen.getByTestId('layer-sigmet'));
    expect(setOff).toHaveBeenCalled();
    const nextOff = setOff.mock.calls[0]?.[0] as Set<string>;
    expect(nextOff.has('sigmet')).toBe(true);
  });

  it('turns annex3 layers and phenomena off', async () => {
    const setOff = vi.fn();
    const setPhenomena = vi.fn();
    const user = userEvent.setup();
    render(
      <LiveWorldMapView
        {...baseProps({
          stationsMode: false,
          annex3Mode: true,
          off: new Set(['metar']),
          setOff,
          phenomena: new Set(['ifr']),
          setPhenomena,
        })}
      />,
    );
    await user.click(screen.getByTestId('layer-metar'));
    await user.click(screen.getByTestId('phenomenon-ifr'));
    expect(setOff).toHaveBeenCalled();
    expect(setPhenomena).toHaveBeenCalled();
  });

  it('re-enables a stations area layer from off', async () => {
    const setOff = vi.fn();
    const user = userEvent.setup();
    render(
      <LiveWorldMapView
        {...baseProps({
          setOff,
          off: new Set(['sigmet']),
        })}
      />,
    );
    await user.click(screen.getByTestId('layer-sigmet'));
    expect(setOff).toHaveBeenCalled();
  });

  it('renders annex3, overlays, temperatures, and error message', async () => {
    const user = userEvent.setup();
    render(
      <LiveWorldMapView
        {...baseProps({
          stationsMode: false,
          annex3Mode: true,
          overlaysMode: true,
          temperaturesMode: true,
          message: 'upstream timeout',
          phenomena: new Set(),
          setPhenomena: vi.fn(),
          setOverlayScale: vi.fn(),
          setTempUnit: vi.fn(),
        })}
      />,
    );
    expect(screen.getByTestId('live-map-annex3-products')).toBeInTheDocument();
    expect(screen.getByTestId('live-map-error')).toHaveTextContent('upstream');
    await user.click(screen.getByTestId('layer-metar'));
    await user.click(screen.getByTestId('layer-taf'));
    await user.click(screen.getByTestId('phenomenon-ifr'));
    await user.click(screen.getByTestId('phenomenon-ifr'));
    await user.click(screen.getByTestId('live-map-overlay-scale-slider'));
    await user.click(screen.getByTestId('live-map-temp-unit-F'));
    expect(screen.getByTestId('live-map-overlay-scale')).toBeInTheDocument();
  });

  it('updates shared filters', async () => {
    const setCountry = vi.fn();
    const setRegion = vi.fn();
    const setTimePreset = vi.fn();
    const user = userEvent.setup();
    render(
      <LiveWorldMapView {...baseProps({ setCountry, setRegion, setTimePreset })} />,
    );
    await user.selectOptions(screen.getByTestId('live-map-country'), 'United States');
    await user.selectOptions(screen.getByTestId('live-map-region'), 'Europe');
    await user.selectOptions(screen.getByTestId('live-map-time'), '1h');
    expect(setCountry).toHaveBeenCalled();
    expect(setRegion).toHaveBeenCalled();
    expect(setTimePreset).toHaveBeenCalled();
  });

  it('renders the stations table and warnings strip and wires their callbacks', async () => {
    const user = userEvent.setup();
    const openStation = vi.fn();
    const setHealthOverlay = vi.fn();
    const showAllHazards = vi.fn();
    render(
      <LiveWorldMapView
        {...baseProps({
          stationRows: buildStationRows([station], Date.now()),
          warningCards: [],
          zoom: 7,
          openStation,
          setHealthOverlay,
          showAllHazards,
        })}
      />,
    );
    expect(screen.getByTestId('live-map-control-bar')).toBeInTheDocument();
    expect(screen.getByTestId('live-map-status')).toHaveTextContent('12 reports');
    expect(screen.getByTestId('live-map-notice')).toHaveTextContent(
      'Aviation Weather Center',
    );
    await user.click(screen.getByTestId('live-map-station-row-TTPP'));
    expect(openStation).toHaveBeenCalledWith('TTPP');
    await user.click(screen.getByTestId('live-map-table-health-overlay'));
    expect(setHealthOverlay).toHaveBeenCalledWith(true);
    await user.click(screen.getByTestId('live-map-warnings-show-all'));
    expect(showAllHazards).toHaveBeenCalled();
    expect(screen.getByTestId('live-map-warnings-empty')).toBeInTheDocument();
  });

  it('hides the stations table outside Stations mode and tolerates missing callbacks', async () => {
    const user = userEvent.setup();
    render(
      <LiveWorldMapView {...baseProps({ stationsMode: false, overlaysMode: true })} />,
    );
    expect(screen.queryByTestId('live-map-station-table')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('live-map-warnings-show-all'));
    const { unmount } = render(
      <LiveWorldMapView {...baseProps({ stationRows: [] })} />,
    );
    await user.click(
      screen.getAllByTestId('live-map-table-health-overlay')[0] as HTMLElement,
    );
    unmount();
  });

  it('toggles the Active reports switch', async () => {
    const setActiveTouched = vi.fn();
    const setActiveOnlyManual = vi.fn();
    const user = userEvent.setup();
    render(
      <LiveWorldMapView {...baseProps({ setActiveTouched, setActiveOnlyManual })} />,
    );
    await user.click(screen.getByTestId('live-map-filter-active-reports'));
    expect(setActiveTouched).toHaveBeenCalledWith(true);
    expect(setActiveOnlyManual).toHaveBeenCalledWith(true);
  });
});
