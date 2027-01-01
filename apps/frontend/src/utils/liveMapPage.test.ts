/**
 * Live map page logic: metrics, verdict, filters, rows, CSV, markers and
 * health parsing. [Corpus: ui-style §Live map] [Corpus: tests]
 */
import { describe, expect, it } from 'vitest';

import type { LivePlace } from '@/models/liveMap';

import {
  filterPagePlaces,
  filtersForStation,
  LMP_DEFAULT_FILTERS,
  normalizeStation,
  passesShow,
  productsQuery,
  regionOption,
  wmoSubregionOptions,
  type LmpFilters,
} from '@/utils/liveMapPageFilters';

import {
  buildVerdict,
  healthRows,
  legendTexts,
  metricStatus,
  metricText,
  pickStation,
  selectedSummary,
  warningsText,
  type LmpHealth,
  type LmpStation,
} from '@/utils/liveMapPageMetrics';
import {
  ageCell,
  buildPageStations,
  cloudCell,
  latestUtc,
  newestReportTime,
  pageSub,
  pctCell,
  qnhCell,
  rawTac,
  tafCell,
  tempCell,
  visibilityCell,
  weatherCell,
  windCell,
} from '@/utils/liveMapPageRows';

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

describe('metrics and verdict', () => {
  it('reads age and percent values with their status', () => {
    const [s] = stationsOf([TTPP], { TTPP: HEALTH }) as [LmpStation];
    expect(metricText(s, 'age')).toBe('4 min');
    expect(metricStatus(s, 'age')).toBe('ok');
    expect(metricText(s, 'tt')).toBe('0%');
    expect(metricStatus(s, 'tt')).toBe('bad');
    expect(metricStatus(s, 'mt')).toBe('ok');
    const old = stationsOf([
      metar(
        'TBPB',
        'METAR TBPB 111600Z 09014KT 9999 29/23 Q1014=',
        '2026-12-11T16:00:00Z',
      ),
    ])[0] as LmpStation;
    expect(metricStatus(old, 'age')).toBe('bad');
    expect(metricStatus(old, 'xsd')).toBe('none');
    expect(metricText(old, 'xsd')).toBe('');
    const silent = {
      ...old,
      row: { ...old.row, age: { text: '', stale: false, minutes: null } },
    };
    expect(metricStatus(silent, 'age')).toBe('none');
    expect(metricText(silent, 'age')).toBe('');
  });

  it('gives the legend texts per metric', () => {
    expect(legendTexts('age')).toEqual({
      ok: '60 min or newer',
      bad: 'Older than 60 min',
      none: 'No report',
    });
    expect(legendTexts('mt').none).toBe('None in period');
  });

  it('writes the warnings sentence', () => {
    expect(warningsText(0)).toBe('No active warnings in view.');
    expect(warningsText(1)).toBe('1 active warning in view.');
    expect(warningsText(3)).toBe('3 active warnings in view.');
  });

  it('builds the bad and the info verdict', () => {
    const list = stationsOf(
      [TTPP, metar('TBPB', 'METAR TBPB 111800Z 09014KT 9999 Q1014=')],
      { TTPP: HEALTH, TBPB: { ...HEALTH, tt: 50 } },
    );
    const one = buildVerdict(list.slice(0, 1), 'tt', 0);
    expect(one.head).toBe('1 of 1 stations is below target');
    const many = buildVerdict(list, 'tt', 2);
    expect(many.tone).toBe('bad');
    expect(many.head).toBe('2 of 2 stations are below target');
    expect(many.sub).toBe('TBPB · TAF timeliness 50%. 2 active warnings in view.');
    expect(many.first?.code).toBe('TBPB');
    const ok = buildVerdict(list, 'mt', 0);
    expect(ok).toEqual({
      tone: 'info',
      head: 'No station is below target',
      sub: 'Coloured by METAR timeliness. No active warnings in view.',
      first: null,
    });
  });

  it('summarises the selected station and picks a fallback', () => {
    const [s] = stationsOf([TTPP], { TTPP: HEALTH }) as [LmpStation];
    expect(selectedSummary(s, 'tt').tail).toBe('TAF timeliness 0%.');
    const noName = { ...s, name: '' };
    expect(selectedSummary(noName, 'xsd').head).toBe('TTPP');
    expect(selectedSummary({ ...s, name: 'Port of Spain' }, 'xsd').head).toBe(
      'TTPP · Port of Spain',
    );
    const none = { ...s, health: null };
    expect(selectedSummary(none, 'tt')).toMatchObject({
      tag: '–',
      status: 'none',
      tail: 'TAF timeliness: none in this period.',
    });
    expect(healthRows(null).map((row) => row[1])).toEqual([null, null, null, null]);
    expect(healthRows(HEALTH)[1]).toEqual(['TAF timeliness', 0]);
    expect(pickStation([s], 'TTPP')).toBe(s);
    expect(pickStation([s], 'XXXX')).toBe(s);
    expect(pickStation([], 'TTPP')).toBeNull();
  });
});

describe('filters', () => {
  const car = metar(
    'TTPP',
    'METAR TTPP 111800Z 09012KT 9999 Q1013=',
    undefined,
    12,
    -70,
  );
  const cam = metar(
    'MHTG',
    'METAR MHTG 111800Z 09012KT 9999 Q1013=',
    undefined,
    14,
    -87,
  );
  const usa = metar(
    'KJFK',
    'METAR KJFK 111800Z 09012KT 9999 Q1013=',
    undefined,
    40,
    -73,
  );
  const area: LivePlace = {
    place_key: 'TTZP',
    product: 'sigmet',
    latitude: 40,
    longitude: 10,
    geometry: { kind: 'polygon', coordinates: [[0, 0]] },
    reports: [{ observed_at: '2026-12-11T18:00:00Z', tac: 'SIGMET' }],
  };

  it('keeps places by ICAO region, WMO region and sub-region', () => {
    const keep = (filters: LmpFilters) =>
      filterPagePlaces([car, cam, usa, area], filters, NOW).map((p) => p.place_key);
    expect(keep(LMP_DEFAULT_FILTERS)).toEqual(['TTPP', 'TTZP']);
    expect(keep({ ...LMP_DEFAULT_FILTERS, sub: 'all' })).toEqual([
      'TTPP',
      'MHTG',
      'TTZP',
    ]);
    expect(
      keep({ ...LMP_DEFAULT_FILTERS, icao: 'all', wmo: 'all', sub: 'all' }),
    ).toEqual(['TTPP', 'MHTG', 'KJFK', 'TTZP']);
    expect(
      keep({ ...LMP_DEFAULT_FILTERS, icao: 'all', wmo: 'VI', sub: 'all' }),
    ).toEqual(['TTZP']);
    expect(
      filterPagePlaces(
        [car],
        { ...LMP_DEFAULT_FILTERS, period: 'latest' },
        NOW + 7_200_000,
      ),
    ).toEqual([]);
    const noReport = { ...car, reports: [] };
    expect(filterPagePlaces([noReport], LMP_DEFAULT_FILTERS, NOW)).toEqual([noReport]);
  });

  it('asks for the products the filters can show', () => {
    expect(productsQuery(LMP_DEFAULT_FILTERS)).toBe(
      'metar,speci,taf,airmet,sigmet,vaa,tca,vona',
    );
    expect(productsQuery({ ...LMP_DEFAULT_FILTERS, layers: new Set(['temps']) })).toBe(
      'metar,speci,taf',
    );
    expect(productsQuery({ ...LMP_DEFAULT_FILTERS, product: 'taf' })).toBe('taf');
    expect(productsQuery({ ...LMP_DEFAULT_FILTERS, product: 'swxa' })).toBe('');
  });

  it('lists sub-regions and region options', () => {
    expect(wmoSubregionOptions('IV').map((o) => o.label)).toEqual([
      'IV · Caribbean',
      'All',
      'IV · Central America',
      'IV · North America',
    ]);
    expect(wmoSubregionOptions('all')).toHaveLength(13);
    expect(wmoSubregionOptions('X')).toEqual([{ value: 'all', label: 'All' }]);
    expect(regionOption('NAM').zoom).toBe(3);
    expect(regionOption('nope').value).toBe('all');
  });

  it('opens the filters on a station and checks codes', () => {
    expect(filtersForStation('KJFK')).toMatchObject({
      icao: 'NAM',
      wmo: 'all',
      sub: 'all',
    });
    expect(filtersForStation('QQQQ').icao).toBe('all');
    expect(normalizeStation(' ttpp ')).toBe('TTPP');
    expect(normalizeStation('TT')).toBe('');
  });

  it('applies the Show choices', () => {
    const list = stationsOf(
      [
        metar('TTPP', 'METAR TTPP 111800Z 09025KT 3000 TSRA Q1013='),
        metar('TBPB', 'METAR TBPB 111600Z 09012KT 9999 Q1013=', '2026-12-11T16:00:00Z'),
        {
          ...metar(
            'TKPK',
            'SPECI TKPK 111750Z ///// 9999 Q1013=',
            '2026-12-11T17:50:00Z',
          ),
          product: 'speci',
        },
        { ...metar('TNCM', 'TAF TNCM 111700Z 1118/1218 09012KT 9999'), product: 'taf' },
      ],
      { TTPP: { ...HEALTH, tt: 10 } },
    );
    const codes = (show: Parameters<typeof passesShow>[1]) =>
      list.filter((s) => passesShow(s, show, 'tt')).map((s) => s.code);
    expect(codes('all')).toHaveLength(4);
    expect(codes('bad')).toEqual(['TTPP']);
    expect(codes('speci')).toEqual(['TKPK']);
    expect(codes('ts')).toEqual(['TTPP']);
    expect(codes('vis')).toEqual(['TTPP']);
    expect(codes('wind')).toEqual(['TTPP']);
    expect(codes('old')).toEqual(['TBPB']);
  });
});

describe('rows', () => {
  it('formats the table cells', () => {
    const [s] = stationsOf([
      metar(
        'TBPB',
        'METAR TBPB 111800Z 09014G25KT 4000 -RA FEW020 SCT045CB M02/M05 Q1014=',
      ),
    ]) as [LmpStation];
    const d = s.row.decoded;
    expect(latestUtc(s.row)).toBe('1800Z');
    expect(ageCell(s.row)).toBe('4');
    expect(weatherCell(d)).toBe('Light rain');
    expect(windCell(d)).toBe('090 / 14G25');
    expect(visibilityCell(d)).toBe('4,000');
    expect(cloudCell(d)).toBe('FEW 2,000 · SCT 4,500 CB');
    expect(tempCell(d)).toBe('-2 / -5');
    expect(qnhCell(d)).toBe('1014');
    expect(tafCell(s.row)).toBe('');
    expect(rawTac(s.row)).toContain('METAR TBPB');
    expect(pctCell(null)).toBe('');
    expect(pctCell(99.6)).toBe('100');
  });

  it('formats calm, CAVOK, variable and missing groups', () => {
    const [cavok] = stationsOf([
      metar('TTPP', 'METAR TTPP 111800Z VRB03KT CAVOK 31/24 Q1013='),
    ]) as [LmpStation];
    expect(weatherCell(cavok.row.decoded)).toBe('None');
    expect(cloudCell(cavok.row.decoded)).toBe('CAVOK');
    expect(windCell(cavok.row.decoded)).toBe('VRB / 3');
    expect(visibilityCell(cavok.row.decoded)).toBe('≥ 10,000');
    const [bare] = stationsOf([metar('TTPP', 'METAR TTPP 111800Z NIL=')]) as [
      LmpStation,
    ];
    expect(windCell(bare.row.decoded)).toBe('');
    expect(visibilityCell(bare.row.decoded)).toBe('');
    expect(tempCell(bare.row.decoded)).toBe('');
    expect(qnhCell(bare.row.decoded)).toBe('');
    const [noDew] = stationsOf([
      metar('TTPP', 'METAR TTPP 111800Z 9999 31/// Q1013='),
    ]) as [LmpStation];
    expect(tempCell(noDew.row.decoded)).toBe('31');
    for (const cell of [
      weatherCell,
      windCell,
      visibilityCell,
      cloudCell,
      tempCell,
      qnhCell,
    ]) {
      expect(cell(null)).toBe('');
    }
  });

  it('reads the TAF column and the raw TAF when there is no METAR', () => {
    const taf = (from: string) => ({
      ...metar(
        'TTPP',
        `TAF TTPP 111700Z ${from} 09012KT 9999 FEW020=`,
        '2026-12-11T17:00:00Z',
      ),
      product: 'taf',
    });
    const [inForce] = stationsOf([TTPP, taf('1118/1218')]) as [LmpStation];
    expect(tafCell(inForce.row)).toBe('Yes');
    const [notYet] = stationsOf([taf('1206/1306')]) as [LmpStation];
    expect(tafCell(notYet.row)).toBe('No');
    expect(rawTac(notYet.row)).toContain('TAF TTPP');
    expect(latestUtc(notYet.row)).toBe('');
    expect(ageCell(notYet.row)).toBe('');
    expect(rawTac({ ...notYet.row, tafReport: null })).toBe('');
  });

  it('gives the newest report time and the sub line', () => {
    expect(newestReportTime([TTPP, metar('TBPB', 'x', 'bad')])).toBe('18:00');
    expect(newestReportTime([])).toBe('');
    expect(pageSub('18:00')).toBe(
      'Aviation Weather Center · not for operational use · updated 18:00 UTC',
    );
    expect(pageSub('')).toBe('Aviation Weather Center · not for operational use');
  });
});
