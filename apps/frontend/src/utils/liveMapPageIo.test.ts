/**
 * Live map page CSV export, markers, health parsing and copy.
 * health parsing. [Corpus: ui-style §Live map] [Corpus: tests]
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { LivePlace } from '@/models/liveMap';
import { LIVE_MAP_PAGE_COPY } from '@/utils/liveMapPageCopy';
import { csvCell, downloadStationsCsv, stationsCsv } from '@/utils/liveMapPageCsv';

import {
  fetchPageHealth,
  healthChunks,
  healthFromDims,
  LMP_HEALTH_MAX_CHUNKS,
} from '@/utils/liveMapPageHealth';
import { escapeHtml, markerHtml, markerLabel } from '@/utils/liveMapPageMarkers';
import { type LmpHealth, type LmpStation } from '@/utils/liveMapPageMetrics';
import { buildPageStations } from '@/utils/liveMapPageRows';
import type { StationTier1Dimension } from '@/utils/stationHealthApi';

const NOW = Date.parse('2026-12-11T18:04:00Z');

/**
 * One METAR place.
 *
 * @param code - ICAO
 * @param tac - METAR text
 * @param at - Observation time
 * @param lat - Latitude
 * @param lng - Longitude
 * @returns Place
 */
function metar(
  code: string,
  tac: string,
  at = '2026-12-11T18:00:00Z',
  lat = 10.6,
  lng = -61.3,
): LivePlace {
  return {
    place_key: code,
    product: 'metar',
    latitude: lat,
    longitude: lng,
    geometry: { kind: 'point' },
    reports: [{ observed_at: at, tac }],
  };
}

const HEALTH: LmpHealth = {
  mt: 100,
  tt: 0,
  xsd: 100,
  syntax: 100,
  avail: 97,
  hasSchedule: true,
};

/**
 * Stations from places.
 *
 * @param places - Places
 * @param health - Health by code
 * @returns Stations
 */
function stationsOf(
  places: LivePlace[],
  health: Record<string, LmpHealth> = {},
): LmpStation[] {
  return buildPageStations(places, new Map(Object.entries(health)), NOW);
}

const TTPP = metar('TTPP', 'METAR TTPP 111800Z 09012KT 9999 FEW022 31/24 Q1013 NOSIG=');

describe('csv', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('neutralises formula cells and quotes', () => {
    expect(csvCell('=SUM(A1)')).toBe(`"'=SUM(A1)"`);
    expect(csvCell('-2 / -5')).toBe(`"'-2 / -5"`);
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('1013')).toBe('"1013"');
  });

  it('writes every column and downloads the file', () => {
    const list = stationsOf(
      [TTPP, metar('TBPB', 'METAR TBPB 111800Z 09014KT 9999 Q1014=')],
      {
        TTPP: HEALTH,
      },
    );
    const text = stationsCsv(list);
    const lines = text.split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('"Station","Name","Latest METAR (UTC)"');
    expect(lines[0]).toContain('"TAF timeliness (%)"');
    expect(lines[2]).toContain('"TTPP"');
    expect(lines[2]?.endsWith('"100","0"')).toBe(true);
    expect(lines[1]?.endsWith('"",""')).toBe(true);
    const create = vi.fn(() => 'blob:x');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});
    downloadStationsCsv(list);
    expect(create).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(1);
    expect(revoke).toHaveBeenCalledWith('blob:x');
  });
});

describe('markers', () => {
  it('escapes and names the marker', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    );
    const [s] = stationsOf([TTPP], { TTPP: HEALTH }) as [LmpStation];
    const html = markerHtml(s, 'tt', true);
    expect(html).toContain('lmp-mk lmp-mk--on');
    expect(html).toContain('lmp-shape--bad');
    expect(html).toContain('TTPP<span class="lmp-mk__val">0%</span>');
    expect(markerHtml(s, 'mt', false)).not.toContain('lmp-mk--on');
    expect(markerLabel({ ...s, name: 'Port of Spain' }, 'tt')).toBe(
      'TTPP Port of Spain, TAF timeliness 0%',
    );
    expect(markerLabel({ ...s, name: '', health: null }, 'xsd')).toBe(
      'TTPP, IWXXM XSD pass no data',
    );
  });
});

describe('health', () => {
  const dim = (
    id: string,
    score: number | null,
    extra: Partial<StationTier1Dimension> = {},
  ) =>
    ({
      id,
      label: id,
      score_pct: score,
      band: 'pass',
      numerator: 1,
      denominator: 1,
      source: 's',
      ...extra,
    }) as StationTier1Dimension;

  it('reads Tier 1 dimensions and the schedule', () => {
    expect(
      healthFromDims([
        dim('metar_timeliness', 98),
        dim('taf_timeliness', 0),
        dim('iwxxm_xsd_pass', 100),
        dim('tac_syntax_validity', 99),
        dim('metar_availability', 96),
      ]),
    ).toEqual({ mt: 98, tt: 0, xsd: 100, syntax: 99, avail: 96, hasSchedule: true });
    expect(
      healthFromDims([
        dim('metar_availability', null, { band: 'grey', denominator: 0 }),
      ]),
    ).toMatchObject({ avail: null, hasSchedule: false, mt: null });
    expect(healthFromDims([]).hasSchedule).toBe(false);
  });

  it('chunks codes and caps the requests', () => {
    const codes = Array.from(
      { length: 1200 },
      (_, i) => `K${String(i).padStart(3, '0')}`,
    );
    const groups = healthChunks(codes);
    expect(groups).toHaveLength(LMP_HEALTH_MAX_CHUNKS);
    expect(groups[0]).toHaveLength(50);
    expect(healthChunks([])).toEqual([]);
  });

  it('fetches scores by code', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            stations: [
              { icao: 'ttpp', tier1_dimensions: [dim('taf_timeliness', 0)] },
              { icao: 'TBPB' },
            ],
          }),
          { status: 200 },
        ),
    );
    vi.stubGlobal('fetch', fetchMock);
    const out = await fetchPageHealth(['TTPP', 'TBPB'], new AbortController().signal);
    expect(out.get('TTPP')?.tt).toBe(0);
    expect(out.get('TBPB')?.mt).toBeNull();
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toContain(
      '/api/v1/station-health?window=1d&icao=TTPP%2CTBPB&limit=2',
    );
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({}), { status: 200 }));
    expect((await fetchPageHealth(['TTPP'], new AbortController().signal)).size).toBe(
      0,
    );
    vi.unstubAllGlobals();
  });
});

describe('copy', () => {
  it('has unique ids and no internal ids in the text', () => {
    const ids = LIVE_MAP_PAGE_COPY.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const entry of LIVE_MAP_PAGE_COPY) {
      expect(entry.text).not.toMatch(/\b(FR|TC|EV)-\d|ADR|\[Corpus/);
    }
  });
});
