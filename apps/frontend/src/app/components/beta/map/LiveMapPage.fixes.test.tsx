/**
 * Beta Live map page: regression tests for the review findings (keyboard
 * markers and focus, table station buttons, metrics loading and failure,
 * no token, address bar, Filters toggle, View reports, crowded labels).
 * Leaflet is mocked the way LiveMapPage.test.tsx mocks it.
 * [Corpus: ui-style §Live map] [Corpus: product §F37] [Corpus: tests]
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { LivePlace } from '@/models/liveMap';
import { LiveMapPage } from './LiveMapPage';

const moveHandlers: Array<() => void> = [];
const map = {
  setView: vi.fn(),
  flyTo: vi.fn(),
  zoomIn: vi.fn(),
  zoomOut: vi.fn(),
  remove: vi.fn(),
  invalidateSize: vi.fn(),
  latLngToContainerPoint: ([lat, lng]: [number, number]) => ({
    x: lng * 20,
    y: -lat * 20,
  }),
  on: vi.fn((event: string, handler: () => void) => {
    if (event === 'moveend') {
      moveHandlers.push(handler);
    }
  }),
  getBounds: () => ({
    getWest: () => -70,
    getSouth: () => 5,
    getEast: () => -55,
    getNorth: () => 20,
  }),
};
map.setView.mockReturnValue(map);

const markerClicks = new Map<string, () => void>();

vi.mock('leaflet', () => ({
  default: {
    map: vi.fn(() => map),
    canvas: vi.fn(() => ({})),
    tileLayer: vi.fn(() => ({ addTo: vi.fn() })),
    divIcon: vi.fn((options: unknown) => options),
    marker: vi.fn((_at: unknown, options: { icon: { html: string } }) => {
      const element = document.createElement('div');
      element.innerHTML = options.icon.html;
      let click: () => void = () => undefined;
      const layer = {
        addTo() {
          document.body.append(element);
          return layer;
        },
        on(event: string, handler: () => void) {
          if (event === 'click') {
            click = handler;
          }
        },
        getElement: () => {
          queueMicrotask(() => {
            const code = element
              .getAttribute('data-testid')
              ?.replace('map-marker-', '');
            if (code) {
              markerClicks.set(code, click);
            }
          });
          return element;
        },
        remove: () => element.remove(),
      };
      return layer;
    }),
  },
}));
vi.mock('leaflet/dist/leaflet.css', () => ({}));

const drawPlace = vi.fn(() => ({ remove: vi.fn() }));
vi.mock('@/utils/liveWorldMapHelpers', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  drawPlace: (...args: unknown[]) => drawPlace(...(args as [])),
}));
const paintTemps = vi.fn(() => [{ remove: vi.fn() }]);
vi.mock('@/utils/liveMapOverlayPaint', () => ({
  paintTemperatureMarkers: (...args: unknown[]) => paintTemps(...(args as [])),
}));

const NOW = new Date();
const at = (minutesAgo: number) => new Date(NOW.getTime() - minutesAgo * 60_000);
const stamp = (date: Date) =>
  `${String(date.getUTCDate()).padStart(2, '0')}${String(date.getUTCHours()).padStart(2, '0')}${String(date.getUTCMinutes()).padStart(2, '0')}Z`;

/**
 * One METAR place in the Caribbean box.
 *
 * @param code - ICAO
 * @param minutesAgo - Age
 * @param lat - Latitude
 * @param lng - Longitude
 * @returns Place
 */
function metar(code: string, minutesAgo: number, lat: number, lng: number): LivePlace {
  const when = at(minutesAgo);
  return {
    place_key: code,
    product: 'metar',
    latitude: lat,
    longitude: lng,
    geometry: { kind: 'point' },
    reports: [
      {
        observed_at: when.toISOString(),
        tac: `METAR ${code} ${stamp(when)} 09012KT 9999 FEW022 31/24 Q1013=`,
      },
    ],
  };
}

const SIGMET: LivePlace = {
  place_key: 'TTZP',
  product: 'sigmet',
  latitude: 12,
  longitude: -65,
  geometry: { kind: 'polygon', coordinates: [[12, -65]] },
  reports: [{ observed_at: at(5).toISOString(), tac: 'TTZP SIGMET 1 VALID' }],
};

const dim = (id: string, score: number | null, band = 'pass', denominator = 1) => ({
  id,
  label: id,
  score_pct: score,
  band,
  numerator: 1,
  denominator,
  source: 's',
});

let places: LivePlace[] = [];
let healthStatus = 200;
let healthPending = false;

const HEALTH = [
  {
    icao: 'TTPP',
    tier1_dimensions: [dim('taf_timeliness', 0), dim('metar_timeliness', 100)],
  },
  { icao: 'TBPB', tier1_dimensions: [dim('taf_timeliness', 100)] },
];

const fetchSpy = vi.fn(async (url: string, _init?: RequestInit) => {
  if (url.includes('/live-map')) {
    return new Response(JSON.stringify({ places }), { status: 200 });
  }
  if (healthPending) {
    return new Promise<Response>(() => undefined);
  }
  return new Response(JSON.stringify({ stations: HEALTH }), { status: healthStatus });
});

beforeEach(() => {
  places = [metar('TTPP', 4, 10.6, -61.3), metar('TBPB', 4, 13.07, -59.5), SIGMET];
  healthStatus = 200;
  healthPending = false;
  vi.stubGlobal('fetch', fetchSpy);
  markerClicks.clear();
  moveHandlers.length = 0;
  window.history.replaceState(null, '', '/live-map');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  document.body.innerHTML = '';
});

/**
 * Render the page and wait for a verdict and the TTPP marker.
 *
 * @param verdictId - Test id of the verdict to wait for
 * @returns Navigate spy
 */
async function renderReady(verdictId = 'map-verdict') {
  const onNavigate = vi.fn();
  render(<LiveMapPage onNavigate={onNavigate} />);
  await screen.findByTestId(verdictId);
  await waitFor(() =>
    expect(screen.getByTestId('map-marker-TTPP')).toBeInTheDocument(),
  );
  return onNavigate;
}

describe('LiveMapPage review findings', () => {
  it('H2 marker selects with Enter and Space, and other keys do nothing', async () => {
    await renderReady();
    const tbpb = screen.getByTestId('map-marker-TBPB');
    expect(tbpb).toHaveAttribute('role', 'button');
    expect(tbpb).toHaveAttribute('tabindex', '0');
    fireEvent.keyDown(tbpb, { key: 'a' });
    expect(screen.queryByTestId('map-selected-toggle')).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    fireEvent.keyDown(tbpb, { key: 'Enter' });
    expect(screen.getByTestId('map-marker-TBPB')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByTestId('map-selected-toggle')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    const space = new KeyboardEvent('keydown', { key: ' ', cancelable: true });
    act(() => {
      screen.getByTestId('map-marker-TTPP').dispatchEvent(space);
    });
    expect(space.defaultPrevented).toBe(true);
    expect(screen.getByTestId('map-marker-TTPP')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('H2 focus stays on the selected marker after the markers are drawn again', async () => {
    await renderReady();
    const before = screen.getByTestId('map-marker-TTPP');
    before.focus();
    expect(document.activeElement).toBe(before);
    fireEvent.keyDown(before, { key: 'Enter' });
    const after = screen.getByTestId('map-marker-TTPP');
    expect(after).not.toBe(before);
    expect(document.activeElement).toBe(after);
  });

  it('H2 a Stations in view station cell is a button that selects', async () => {
    const user = userEvent.setup();
    await renderReady();
    await user.click(screen.getByTestId('map-stations-toggle'));
    const pickBtn = screen.getByTestId('map-pick-TTPP');
    expect(pickBtn.tagName).toBe('BUTTON');
    expect(pickBtn).toHaveClass('bp-stb');
    expect(pickBtn).toHaveTextContent('TTPP');
    expect(pickBtn).toHaveAttribute('aria-pressed', 'false');
    pickBtn.focus();
    await user.keyboard('{Enter}');
    expect(screen.getByTestId('map-marker-TTPP')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(document.activeElement).toBe(screen.getByTestId('map-selected-toggle'));
    await user.click(screen.getByTestId('map-stations-toggle'));
    expect(screen.getByTestId('map-row-TTPP')).toHaveClass('bp-row-sel');
    expect(screen.getByTestId('map-pick-TTPP')).toHaveAttribute('aria-pressed', 'true');
  });

  it('M1 the verdict waits for station metrics instead of an all-clear', async () => {
    healthPending = true;
    await renderReady('map-metrics-loading');
    expect(screen.getByTestId('map-metrics-loading')).toHaveTextContent(
      'Loading station metrics…',
    );
    expect(screen.queryByText('No station is below target')).toBeNull();
    fireEvent.change(screen.getByTestId('map-colour-by'), { target: { value: 'age' } });
    expect(screen.getByTestId('map-verdict')).toHaveTextContent(
      'No station is below target',
    );
  });

  it('M1 failed metrics give a neutral verdict with Try again', async () => {
    healthStatus = 500;
    await renderReady('map-metrics-error');
    const panel = screen.getByTestId('map-metrics-error');
    expect(panel).toHaveAttribute('data-tone', 'neutral');
    expect(panel).toHaveTextContent(
      'Station metrics could not be loaded.The map still shows the latest reports.',
    );
    expect(screen.queryByText('No station is below target')).toBeNull();
    healthStatus = 200;
    fireEvent.click(screen.getByTestId('map-metrics-retry'));
    expect(await screen.findByTestId('map-verdict')).toHaveTextContent(
      '1 of 2 stations is below target',
    );
  });

  it('M9 the page sends no Authorization header (it is public)', async () => {
    await renderReady();
    expect(fetchSpy.mock.calls.length).toBeGreaterThanOrEqual(2);
    for (const [, init] of fetchSpy.mock.calls) {
      expect(new Headers(init?.headers).has('Authorization')).toBe(false);
    }
  });

  it('L8 selecting another station updates ?station= in place', async () => {
    window.history.replaceState(null, '', '/live-map?station=TTPP');
    await renderReady();
    await waitFor(() => expect(markerClicks.get('TBPB')).toBeDefined());
    act(() => markerClicks.get('TBPB')?.());
    expect(window.location.search).toBe('?station=TBPB');
  });

  it('L9 the Filters toggle names the panel it controls when open', async () => {
    const user = userEvent.setup();
    await renderReady();
    const toggle = screen.getByTestId('map-filters-toggle');
    expect(toggle).not.toHaveAttribute('aria-controls');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveAttribute('aria-controls', 'map-filters');
    expect(document.getElementById('map-filters')).toBe(
      screen.getByTestId('map-filters'),
    );
  });

  it('View reports opens TAF for TAF timeliness and METAR for other metrics', async () => {
    const onNavigate = await renderReady();
    await waitFor(() => expect(markerClicks.get('TTPP')).toBeDefined());
    act(() => markerClicks.get('TTPP')?.());
    fireEvent.click(screen.getByTestId('map-selected-reports'));
    expect(onNavigate).toHaveBeenLastCalledWith('feed', '?station=TTPP&product=TAF');
    fireEvent.change(screen.getByTestId('map-colour-by'), { target: { value: 'mt' } });
    fireEvent.click(screen.getByTestId('map-selected-reports'));
    expect(onNavigate).toHaveBeenLastCalledWith('feed', '?station=TTPP&product=METAR');
  });

  it('L5 close markers hide the value label but keep the code', async () => {
    places = [metar('TTPP', 4, 10.6, -61.3), metar('TTPX', 4, 10.65, -61.25)];
    await renderReady();
    await waitFor(() =>
      expect(screen.getByTestId('map-marker-TTPP').innerHTML).not.toContain(
        'lmp-mk__val',
      ),
    );
    expect(screen.getByTestId('map-marker-TTPX').innerHTML).toContain('TTPX');
    expect(screen.getByTestId('map-marker-TTPX').innerHTML).not.toContain(
      'lmp-mk__val',
    );
  });
});
