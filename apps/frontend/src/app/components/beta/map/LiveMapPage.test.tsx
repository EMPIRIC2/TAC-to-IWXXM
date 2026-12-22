/**
 * Beta Live map page: loading, error with Try again, verdicts, markers,
 * filters, colour-by metrics, Selected station and Stations in view.
 * Leaflet is mocked the way the existing map tests mock it.
 * [Corpus: ui-style §Live map] [Corpus: product §F37] [Corpus: tests]
 */
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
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
let liveStatus = 200;
let healthStatus = 200;
let healthStations: unknown[] = [];

beforeEach(() => {
  places = [metar('TTPP', 4, 10.6, -61.3), metar('TBPB', 4, 13.07, -59.5), SIGMET];
  liveStatus = 200;
  healthStatus = 200;
  healthStations = [
    {
      icao: 'TTPP',
      tier1_dimensions: [
        dim('metar_timeliness', 100),
        dim('taf_timeliness', 0),
        dim('iwxxm_xsd_pass', 100),
        dim('tac_syntax_validity', 100),
        dim('metar_availability', null, 'grey', 0),
      ],
    },
    {
      icao: 'TBPB',
      tier1_dimensions: [dim('metar_timeliness', 96), dim('metar_availability', 90)],
    },
  ];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.includes('/live-map')) {
        return new Response(JSON.stringify({ places }), { status: liveStatus });
      }
      return new Response(JSON.stringify({ stations: healthStations }), {
        status: healthStatus,
      });
    }),
  );
  markerClicks.clear();
  moveHandlers.length = 0;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  document.body.innerHTML = '';
});

/**
 * Render the page and wait for the verdict.
 *
 * @param focusStation - Station to open on
 * @returns Navigate spy
 */
async function renderReady(focusStation?: string, verdictId = 'map-verdict') {
  const onNavigate = vi.fn();
  render(<LiveMapPage onNavigate={onNavigate} focusStation={focusStation} />);
  await screen.findByTestId(verdictId);
  await waitFor(() =>
    expect(screen.getByTestId('map-marker-TTPP')).toBeInTheDocument(),
  );
  return onNavigate;
}

describe('LiveMapPage', () => {
  it('shows loading, then the bad verdict for TAF timeliness', async () => {
    render(<LiveMapPage onNavigate={vi.fn()} />);
    expect(screen.getByTestId('map-loading')).toHaveTextContent('Loading…');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Live map');
    const verdict = await screen.findByTestId('map-verdict');
    await waitFor(() =>
      expect(verdict).toHaveTextContent('1 of 2 stations is below target'),
    );
    expect(verdict).toHaveAttribute('data-tone', 'bad');
    expect(verdict).toHaveTextContent(
      'TTPP · TAF timeliness 0%. No active warnings in view.',
    );
    expect(screen.getByTestId('map-sub')).toHaveTextContent(
      /Aviation Weather Center · not for operational use · updated \d\d:\d\d UTC/,
    );
    expect(screen.getByTestId('map-region-chip')).toHaveTextContent('CAR · Caribbean');
    expect(screen.getByTestId('map-legend')).toHaveTextContent('95% or above');
    expect(screen.getByTestId('map-legend')).toHaveTextContent(
      'OpenStreetMap contributors, ODbL',
    );
    const notice = screen.getByTestId('map-beta-notice');
    expect(notice).toHaveTextContent('Station details and the stations table');
    // Nothing is listed as missing, so the column is left out.
    expect(notice).not.toHaveTextContent('Not yet');
    expect(drawPlace).toHaveBeenCalled();
  });

  it('marks stations by status and selects one on click', async () => {
    const onNavigate = await renderReady();
    const ttpp = screen.getByTestId('map-marker-TTPP');
    expect(ttpp.getAttribute('aria-label')).toMatch(/^TTPP.*, TAF timeliness 0%$/);
    expect(ttpp.innerHTML).toContain('lmp-shape--bad');
    expect(screen.getByTestId('map-marker-TBPB').innerHTML).toContain(
      'lmp-shape--none',
    );
    await waitFor(() => expect(markerClicks.get('TBPB')).toBeDefined());
    act(() => markerClicks.get('TBPB')?.());
    expect(screen.getByTestId('map-selected-toggle')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByTestId('map-marker-TBPB')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByTestId('map-selected-avail')).toHaveTextContent('90%');
    fireEvent.click(screen.getByTestId('map-selected-reports'));
    expect(onNavigate).toHaveBeenCalledWith('feed', '?station=TBPB&product=TAF');
  });

  it('Show selects the first station below target and opens its section', async () => {
    const user = userEvent.setup();
    const onNavigate = await renderReady();
    await waitFor(() =>
      expect(screen.getByTestId('map-verdict-show')).toBeInTheDocument(),
    );
    await user.click(screen.getByTestId('map-verdict-show'));
    const section = screen.getByTestId('map-selected');
    expect(screen.getByTestId('map-selected-tag')).toHaveTextContent('0%');
    expect(section).toHaveTextContent('TAF timeliness 0%.');
    expect(screen.getByTestId('map-selected-raw')).toHaveTextContent('METAR TTPP');
    expect(screen.getByTestId('map-selected-avail')).toHaveTextContent('No schedule');
    expect(section).toHaveTextContent('▼');
    await user.click(screen.getByTestId('map-selected-health'));
    expect(onNavigate).toHaveBeenCalledWith('stations', '?station=TTPP');
    await user.click(screen.getByTestId('map-selected-toggle'));
    expect(screen.queryByTestId('map-selected-raw')).not.toBeInTheDocument();
  });

  it('changes the colour-by metric and its legend', async () => {
    await renderReady();
    const select = screen.getByTestId('map-colour-by');
    fireEvent.change(select, { target: { value: 'age' } });
    expect(screen.getByTestId('map-legend')).toHaveTextContent('60 min or newer');
    expect(screen.getByTestId('map-legend')).toHaveTextContent('No report');
    expect(screen.getByTestId('map-verdict')).toHaveTextContent(
      'No station is below target',
    );
    expect(screen.getByTestId('map-verdict')).toHaveTextContent(
      'Coloured by Latest METAR age. No active warnings in view.',
    );
    expect(screen.queryByTestId('map-verdict-show')).not.toBeInTheDocument();
    fireEvent.change(select, { target: { value: 'mt' } });
    expect(screen.getByTestId('map-legend')).toHaveTextContent('None in period');
    fireEvent.change(select, { target: { value: 'xsd' } });
    expect(screen.getByTestId('map-marker-TBPB').getAttribute('aria-label')).toContain(
      'IWXXM XSD pass no data',
    );
    expect(screen.getByTestId('map-selected-tag')).toHaveTextContent('–');
  });

  it('shows the error and loads again with Try again', async () => {
    liveStatus = 500;
    render(<LiveMapPage onNavigate={vi.fn()} />);
    const error = await screen.findByTestId('map-error');
    expect(error).toHaveTextContent('Could not load this data');
    liveStatus = 200;
    fireEvent.click(screen.getByTestId('map-retry'));
    expect(await screen.findByTestId('map-verdict')).toBeInTheDocument();
  });

  it('shows the empty table when no station is in view', async () => {
    const user = userEvent.setup();
    places = [];
    render(<LiveMapPage onNavigate={vi.fn()} />);
    expect(await screen.findByTestId('map-verdict')).toHaveTextContent(
      'No station is below target',
    );
    expect(screen.queryByTestId('map-selected')).not.toBeInTheDocument();
    expect(screen.getByTestId('map-stations-count')).toHaveTextContent('0');
    await user.click(screen.getByTestId('map-stations-toggle'));
    expect(screen.getByTestId('map-empty')).toHaveTextContent('No stations in view.');
    expect(screen.getByTestId('map-export')).toBeDisabled();
    expect(screen.getByTestId('map-sub')).toHaveTextContent(
      /^Aviation Weather Center · not for operational use$/,
    );
  });

  it('lists the stations with fewer and all columns, Show and export', async () => {
    const user = userEvent.setup();
    await renderReady();
    const section = screen.getByTestId('map-stations');
    expect(section).toHaveTextContent('2 stations with their latest METAR.');
    await user.click(screen.getByTestId('map-stations-toggle'));
    const few = screen.getByTestId('map-table-few');
    expect(within(few).getAllByRole('columnheader')).toHaveLength(6);
    expect(
      within(screen.getByTestId('map-row-TTPP')).getAllByRole('cell')[1],
    ).toHaveTextContent('4');
    const toggle = screen.getByTestId('map-columns-toggle');
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(toggle).toHaveTextContent('All columns');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(toggle).toHaveTextContent('Fewer columns');
    const all = screen.getByTestId('map-table-all');
    expect(within(all).getAllByRole('columnheader')).toHaveLength(12);
    const ttpp = within(screen.getByTestId('map-row-TTPP')).getAllByRole('cell');
    expect(ttpp[9]).toHaveTextContent('100');
    expect(ttpp[10]).toHaveTextContent('▼ 0');
    expect(ttpp[8]).toHaveTextContent('');
    const tbpb = within(screen.getByTestId('map-row-TBPB')).getAllByRole('cell');
    expect(tbpb[8]).toHaveTextContent('');
    expect(tbpb[10]).toHaveTextContent('');
    expect(tbpb[9]).toHaveTextContent('96');
    fireEvent.mouseEnter(within(all).getByText('QNH'));
    expect(screen.getByTestId('beta-tip')).toHaveTextContent(
      'Pilots set their altimeters',
    );
    expect(section).toHaveTextContent('A blank cell means the metric does not apply');
    const create = vi.fn(() => 'blob:y');
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});
    await user.click(screen.getByTestId('map-export'));
    expect(click).toHaveBeenCalled();
    await user.selectOptions(screen.getByTestId('map-show'), 'bad');
    expect(screen.queryByTestId('map-row-TBPB')).not.toBeInTheDocument();
    await user.selectOptions(screen.getByTestId('map-show'), 'ts');
    expect(screen.getByTestId('map-empty')).toHaveTextContent(
      'No station matches this choice.',
    );
    await user.click(screen.getByTestId('map-stations-toggle'));
    expect(screen.queryByTestId('map-show')).not.toBeInTheDocument();
  });

  it('opens and closes the filters and applies them', async () => {
    const user = userEvent.setup();
    await renderReady();
    const button = screen.getByTestId('map-filters-toggle');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('map-filters')).not.toBeInTheDocument();
    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    await user.selectOptions(screen.getByTestId('map-filter-icao'), 'NAM');
    expect(map.setView).toHaveBeenLastCalledWith([45, -100], 3);
    expect(screen.getByTestId('map-region-chip')).toHaveTextContent(
      'NAM · North America',
    );
    expect(screen.getByTestId('map-stations-count')).toHaveTextContent('0');
    await user.selectOptions(screen.getByTestId('map-filter-icao'), 'CAR');
    await user.selectOptions(screen.getByTestId('map-filter-period'), '3h');
    await user.selectOptions(screen.getByTestId('map-filter-wmo'), 'all');
    expect(screen.getByTestId('map-filter-sub')).toHaveValue('all');
    await user.selectOptions(screen.getByTestId('map-filter-sub'), 'Caribbean');
    await user.click(screen.getByTestId('map-layer-sigmet'));
    expect(screen.getByTestId('map-layer-sigmet')).not.toBeChecked();
    await user.click(screen.getByTestId('map-layer-temps'));
    expect(paintTemps).toHaveBeenCalled();
    await user.selectOptions(screen.getByTestId('map-filter-product'), 'swxa');
    expect(screen.queryByTestId('map-loading')).not.toBeInTheDocument();
    expect(screen.getByTestId('map-stations-count')).toHaveTextContent('0');
    await user.click(button);
    expect(screen.queryByTestId('map-filters')).not.toBeInTheDocument();
  });

  it('zooms with its own buttons and follows map moves', async () => {
    let resized: () => void = () => undefined;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resized = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    await renderReady();
    resized();
    expect(map.invalidateSize).toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('map-zoom-in'));
    fireEvent.click(screen.getByTestId('map-zoom-out'));
    expect(map.zoomIn).toHaveBeenCalledTimes(1);
    expect(map.zoomOut).toHaveBeenCalledTimes(1);
    act(() => moveHandlers.forEach((handler) => handler()));
    expect(screen.getByTestId('map-host')).toBeInTheDocument();
  });

  it('opens on the focus station and keeps going when health fails', async () => {
    healthStatus = 500;
    await renderReady(' tbpb ', 'map-metrics-error');
    expect(screen.getByTestId('map-selected-toggle')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByTestId('map-selected')).toHaveTextContent(
      'TAF timeliness: none in this period.',
    );
    expect(screen.getByTestId('map-selected-avail')).toHaveTextContent('No schedule');
    await waitFor(() => expect(map.flyTo).toHaveBeenCalledWith([13.07, -59.5], 8));
    expect(screen.getByTestId('map-region-chip')).toHaveTextContent('CAR · Caribbean');
    fireEvent.click(screen.getByTestId('map-stations-toggle'));
    fireEvent.click(screen.getByTestId('map-columns-toggle'));
    const cells = within(screen.getByTestId('map-row-TTPP')).getAllByRole('cell');
    expect(cells[9]).toHaveTextContent('');
  });

  it('says one station with its latest METAR', async () => {
    places = [metar('TTPP', 4, 10.6, -61.3)];
    await renderReady();
    expect(screen.getByTestId('map-stations')).toHaveTextContent(
      '1 station with its latest METAR.',
    );
  });
});
