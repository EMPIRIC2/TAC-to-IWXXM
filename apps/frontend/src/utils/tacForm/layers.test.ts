/**
 * TC-UFB-054 / TC-UFB-055 — corners and positions of a report, the map layers
 * they give, and what a drawing writes.
 * [Corpus: tests TC-UFB-054 TC-UFB-055] [Corpus: fr FR-110]
 */
import { describe, expect, it } from 'vitest';

import { recordedReport } from '@/test/breakdownSamples';
import { formOf, startState } from './actions';
import {
  areaStatus,
  areaText,
  cornerLines,
  isCrossed,
  pointsOf,
  readPoint,
  withPoints,
  wrap,
  writePoint,
} from './corners';
import { layersOf, moveLayer, movePoints, setRing } from './layers';
import type { FormReportType } from './types';

const SIGMET = recordedReport('sigmet').tac;
const VAA = recordedReport('vaa').tac;
const TCA = recordedReport('tca').tac;
const layers = (type: FormReportType, tac: string) =>
  layersOf(type, formOf(startState(type, tac)));

describe('AC18 positions', () => {
  it.each([
    ['N1230 W06000', [12.5, -60]],
    ['S12 E060', [-12, 60]],
    ['N1230W06000', [12.5, -60]],
  ])('reads %s', (text, point) => {
    expect(readPoint(text)).toEqual(point);
  });

  it.each(['N12', 'N9100 W06000', 'N1260 W06000', 'N1200 W18100', 'N1200 W06060', 'X'])(
    'does not read %s',
    (text) => {
      expect(readPoint(text)).toBeNull();
    },
  );

  it('writes degrees and minutes, and keeps the longitude in range', () => {
    expect(writePoint([-5.5, 7.25])).toBe('S0530 E00715');
    expect(writePoint([11.9999, -60])).toBe('N1200 W06000');
    expect([wrap(190), wrap(-190), wrap(-180), wrap(540)]).toEqual([
      -170, 170, -180, -180,
    ]);
  });
});

describe('AC18 corners', () => {
  it('shows one corner per line and closes the area by itself', () => {
    const lines = ['N12 W060', 'N14 W058', 'N12 W056'];
    const text = 'N12 W060 - N14 W058 - N12 W056 - N12 W060';
    expect(cornerLines(text)).toEqual(lines);
    expect(areaText(['n12  w060 -', '', ...lines.slice(1)])).toBe(text);
    expect(areaText(lines.slice(0, 2))).toBe('N12 W060 - N14 W058');
  });

  it.each([
    ['', 'ok', 'No corners yet'],
    ['N12 W060', 'error', '1 corner, needs at least 3'],
    ['N12 W060 - N14', 'error', 'Line 2 is not a position, like N1200 W06000'],
    ['N12 W060 - N14 W058 - N12 W056 - N12 W060', 'ok', '3 corners'],
    ['N10 W060 - N12 W058 - N12 W060 - N10 W058', 'error', '4 corners, edges cross'],
  ])('says what is wrong with %s', (text, level, words) => {
    expect(areaStatus(text)).toEqual({ level, text: words });
  });

  it('finds crossing edges only between edges that do not touch', () => {
    expect(isCrossed([])).toBe(false);
    expect(
      isCrossed([
        [0, 0],
        [0, 2],
        [2, 2],
        [2, 0],
      ]),
    ).toBe(false);
  });
});

describe('AC18 positions in a line', () => {
  it('puts the points where the old ones were', () => {
    const line = 'FL250/300 N5400 E15930 - N5400 E16100 - N5300 E15945 MOV SE 20KT';
    expect(pointsOf(line)).toHaveLength(3);
    expect(withPoints(line, [[50, 160]], '')).toBe(
      'FL250/300 N5000 E16000 MOV SE 20KT',
    );
    expect(withPoints(line, [], '')).toBe('FL250/300 MOV SE 20KT');
  });

  it('closes an area that was closed', () => {
    const line = 'N12 W060 - N14 W058 - N12 W056 - N12 W060';
    const next = withPoints(
      line,
      [
        [10, -60],
        [12, -58],
        [10, -56],
      ],
      '',
    );
    expect(next).toBe('N1000 W06000 - N1200 W05800 - N1000 W05600 - N1000 W06000');
    expect(withPoints(line, [[10, -60]], '')).toBe('N1000 W06000');
  });

  it.each([
    ['23/1900Z NO VA EXP', '23/1900Z N5000 E16000'],
    ['', '23/0700Z N5000 E16000'],
    ['FL250/300 MOV SE 20KT', 'FL250/300 N5000 E16000 MOV SE 20KT'],
  ])('adds the points to "%s"', (line, wanted) => {
    expect(withPoints(line, [[50, 160]], '23/0700Z')).toBe(wanted);
  });

  it('keeps the words for no ash when nothing is drawn', () => {
    expect(withPoints('23/1900Z NO VA EXP', [], '')).toBe('23/1900Z NO VA EXP');
  });
});

describe('AC18 layers of a report', () => {
  it('gives a SIGMET its area and movement', () => {
    expect(layers('SIGMET', SIGMET)).toEqual([
      expect.objectContaining({
        id: 'area',
        kind: 'area',
        points: [
          [12, -60],
          [14, -58],
          [12, -56],
          [10, -58],
        ],
        motion: { direction: 'W', knots: 10 },
      }),
    ]);
    const still = SIGMET.replace('MOV W 10KT', 'STNR');
    expect(layers('AIRMET', still.replace('SIGMET', 'AIRMET'))[0]?.motion?.knots).toBe(
      0,
    );
  });

  it('gives an ash advisory the volcano and each cloud', () => {
    const all = layers('VAA', VAA);
    expect(all.map((one) => one.label)).toEqual([
      'Volcano',
      'Observed',
      '+6 h',
      '+12 h',
      '+18 h',
    ]);
    expect(all.map((one) => one.points.length)).toEqual([1, 3, 4, 4, 0]);
    expect(all[1]?.motion).toEqual({ direction: 'SE', knots: 20 });
  });

  it('gives a cyclone advisory its track and the size of the cloud', () => {
    const all = layers('TCA', TCA);
    expect(all).toHaveLength(5);
    expect(all[0]).toMatchObject({ ring: 250, isTrack: true, points: [[27.1, -73.1]] });
    expect(layers('TCA', TCA.replace(/^CB:.*\n/m, ''))[0]?.ring).toBe(0);
  });

  it('gives a type without a position no layers', () => {
    expect(layers('SWXA', recordedReport('swxa').tac)).toEqual([]);
  });
});

describe('AC18 drawing writes the report', () => {
  const sigmet = () => startState('SIGMET', SIGMET);

  it('writes the corners of a SIGMET, closed', () => {
    const state = movePoints(sigmet(), 'area', [
      [13, -60],
      [14, -58],
      [12, -56],
    ]);
    expect(state.tac).toBe(
      SIGMET.replace(
        /WI .* TOP/,
        'WI N1300 W06000 - N1400 W05800 - N1200 W05600 - N1300 W06000 TOP',
      ),
    );
  });

  it('writes the movement in the unit of the report', () => {
    const east = { direction: 'E', knots: 15 };
    expect(moveLayer(sigmet(), 'area', east).tac).toContain(' MOV E 15KT NC=');
    const metric = startState('SIGMET', SIGMET.replace('10KT', '20KMH'));
    expect(moveLayer(metric, 'area', east).tac).toContain(' MOV E 30KMH NC=');
    expect(moveLayer(sigmet(), 'area', { ...east, knots: 0 }).tac).toContain(
      ' STNR NC=',
    );
  });

  it('writes the movement of an ash cloud', () => {
    const vaa = startState('VAA', VAA);
    const turned = moveLayer(vaa, 'OBS VA CLD', { direction: 'N', knots: 5 });
    expect(turned.tac).toContain('N5300 E15945 MOV N 5KT\n');
    const metric = layers('VAA', VAA.replace('SE 20KT', 'SE 37KMH'));
    expect(metric[1]?.motion).toEqual({ direction: 'SE', knots: 20 });
    const stopped = moveLayer(vaa, 'OBS VA CLD', { direction: 'N', knots: 0 });
    expect(stopped.tac).toContain('N5300 E15945\nFCST');
  });

  it('writes the first movement of a report without one', () => {
    const none = startState('SIGMET', SIGMET.replace(' MOV W 10KT', ''));
    expect(moveLayer(none, 'area', { direction: 'E', knots: 5 }).tac).toBe(
      SIGMET.replace('MOV W 10KT', 'MOV E 5KT'),
    );
  });

  it('writes a forecast position with its time', () => {
    const state = movePoints(startState('TCA', TCA), 'FCST PSN +12 HR', [
      [28.5, -74.5],
    ]);
    expect(state.tac).toContain('\nFCST PSN +12 HR: 26/0600Z N2830 W07430\n');
  });

  it('writes no time when the report has none', () => {
    const empty = startState('TCA', '');
    expect(movePoints(empty, 'OBS PSN', [[28, -74]]).tac).toBe(
      'TC ADVISORY\nOBS PSN: N2800 W07400=',
    );
    expect(movePoints(startState('VAA', ''), 'PSN', [[54, 159]]).tac).toBe(
      'VA ADVISORY\nPSN: N5400 E15900=',
    );
  });

  it('writes the size of the cloud', () => {
    expect(setRing(startState('TCA', TCA), 200).tac).toBe(
      TCA.replace('250NM', '200NM'),
    );
    expect(setRing(startState('TCA', ''), 200).tac).toBe('');
  });
});
