/**
 * TC-UFB-043 — change groups of a TAF and the forecast timeline.
 * [Corpus: tests TC-UFB-043] [Corpus: fr FR-109]
 */
import { describe, expect, it } from 'vitest';

import { addChange, CHANGE_KINDS, removeChange, setKind, timelineOf } from './changes';
import { parseTac } from './parse';

const BASE = 'TAF TTPP 241130Z 2412/2512 09012KT 9999';
const TAF = `${BASE} TEMPO 2414/2418 4000 SHRA BECMG 2422/2424 07006KT=`;
const form = (tac: string) => parseTac('TAF', tac);

describe('AC17 change groups', () => {
  it.each(CHANGE_KINDS)('adds %s at the end and takes it out again', (kind) => {
    const added = addChange(form(TAF), kind);
    expect(added).toBe(TAF.replace('=', ` ${kind}=`));
    expect(form(added).fields.at(-1)).toMatchObject({ id: '2.kind' });
    expect(removeChange(form(added), 2)).toBe(TAF);
  });

  it('adds to an empty text and to a text with no equals sign', () => {
    expect(addChange(form(''), 'TEMPO')).toBe('TAF TEMPO=');
    expect(addChange(form(BASE), 'FM')).toBe(`${BASE} FM=`);
  });

  it('takes the first and the last change out', () => {
    expect(removeChange(form(TAF), 0)).toBe(`${BASE} BECMG 2422/2424 07006KT=`);
    expect(removeChange(form(TAF.replace('=', '')), 1)).toBe(
      `${BASE} TEMPO 2414/2418 4000 SHRA`,
    );
    expect(removeChange(form(TAF), 5)).toBe(TAF);
  });

  it.each([
    [0, 'PROB40 TEMPO', TAF.replace('TEMPO', 'PROB40 TEMPO')],
    [0, 'FM', TAF.replace('TEMPO 2414/2418', 'FM241400')],
    [5, 'FM', TAF],
  ])('writes change %i as %s', (row, kind, expected) => {
    expect(setKind(form(TAF), row, kind)).toBe(expected);
  });

  it('gives an FM group a period when it gets another kind', () => {
    expect(setKind(form(`${BASE} FM241800 07006KT=`), 0, 'BECMG')).toBe(
      `${BASE} BECMG 2418/2512 07006KT=`,
    );
    expect(setKind(form('TAF TTPP FM241800='), 0, 'BECMG')).toBe(
      'TAF TTPP BECMG 2418/2418=',
    );
    expect(setKind(form('TAF TTPP FM='), 0, 'BECMG')).toBe('TAF TTPP BECMG=');
  });
});

describe('AC17 timeline', () => {
  it('has five times and a bar for each change', () => {
    const timeline = timelineOf(form(TAF));
    expect(timeline?.ticks).toEqual(['12:00', '18:00', '00:00', '06:00', '12:00']);
    expect(timeline?.bars).toEqual([
      {
        row: 0,
        kind: 'TEMPO',
        left: (2 / 24) * 100,
        width: (4 / 24) * 100,
        isTemporary: true,
      },
      {
        row: 1,
        kind: 'BECMG',
        left: (10 / 24) * 100,
        width: (2 / 24) * 100,
        isTemporary: false,
      },
    ]);
  });

  it('draws an FM group to the end of the forecast', () => {
    const [bar] = timelineOf(form(`${BASE} FM250000 07006KT=`))?.bars ?? [];
    expect(bar).toMatchObject({ kind: 'FM', left: 50, width: 50, isTemporary: false });
  });

  it('goes over the end of a month', () => {
    const tac = 'TAF TTPP 311130Z 3112/0112 09012KT 9999 TEMPO 0100/0106 TS=';
    expect(timelineOf(form(tac))?.bars[0]).toMatchObject({ left: 50, width: 25 });
  });

  it.each(['2410/2414', '2510/2514', '2416/2414', '2414', '24'])(
    'draws no bar for the period %s',
    (period) => {
      expect(timelineOf(form(`${BASE} TEMPO ${period} TS=`))?.bars).toEqual([]);
    },
  );

  it.each(['TAF TTPP 241130Z 09012KT=', 'TAF TTPP 241130Z 2412/2412 09012KT='])(
    'is not there for %s',
    (tac) => {
      expect(timelineOf(form(tac))).toBeNull();
    },
  );
});
