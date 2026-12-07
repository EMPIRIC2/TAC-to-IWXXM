/**
 * LiveWorldMapView presentational branches (stations / annex3 / overlays / temps).
 */

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { LiveWorldMapView } from './LiveWorldMapView';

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
});
