/**
 * What the map shows of a report, and what drawing on it writes.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import { HAZARD_COPY, stepLabel } from '../convertHazardCopy';
import { formOf, typeValue, type FormState } from './actions';
import {
  areaText,
  cornerLines,
  pointsOf,
  readPoints,
  withPoints,
  writePoint,
  type Point,
} from './corners';
import type { FormReportType, TacForm } from './types';
import { fieldOf } from './types';

const KM_PER_NM = 1.852;

/**
 * Movement: a compass direction and a speed in knots, 0 when it stands still.
 * @example
 * // const motion: Motion = { direction: 'W', knots: 10 };
 */
export interface Motion {
  direction: string;
  knots: number;
}

/**
 * One area or position on the map; its id is the field it writes.
 * @example
 * // { id: 'area', label: 'Area', kind: 'area', points: [], directions: 16, motion: null }
 */
export interface MapLayer {
  id: string;
  label: string;
  kind: 'area' | 'point';
  points: Point[];
  /** Number of compass directions of its movement; 0 when it has none. */
  directions: 0 | 8 | 16;
  motion: Motion | null;
  /** Radius in nautical miles, or 0. */
  ring: number;
  /** Whether a line joins it to the next position. */
  isTrack: boolean;
}

/** Movement in a value. */
function motionOf(value: string): Motion | null {
  const match = /(?:^|\bMOV )([NESW]{1,3}) (\d+)(KT|KMH)/.exec(value);
  if (!match) {
    return value === 'STNR' ? { direction: 'N', knots: 0 } : null;
  }
  const speed = Number(match[2]) / (match[3] === 'KMH' ? KM_PER_NM : 1);
  return { direction: match[1] as string, knots: Math.round(speed) };
}

const layer = (
  id: string,
  label: string,
  kind: MapLayer['kind'],
  points: Point[],
  more: Partial<MapLayer> = {},
): MapLayer => ({
  id,
  label,
  kind,
  points: kind === 'point' ? points.slice(0, 1) : points,
  directions: 0,
  motion: null,
  ring: 0,
  isTrack: false,
  ...more,
});

/**
 * Layers of a report; a type without an area or a position has none.
 * @param type - Report type
 * @param form - Report as fields
 * @example
 * // layersOf('TCA', form).map((one) => one.label); // ['Observed', '+6 h', …]
 */
export function layersOf(type: FormReportType, form: TacForm): MapLayer[] {
  const text = (id: string) => (fieldOf(form, id)?.text ?? '').replace(/\s+/g, ' ');
  if (type === 'SIGMET' || type === 'AIRMET') {
    const points = readPoints(cornerLines(text('area')));
    const motion = motionOf(text('mov'));
    return [
      layer('area', HAZARD_COPY.area, 'area', points, { directions: 16, motion }),
    ];
  }
  if (type === 'VAA') {
    const cloud = text('OBS VA CLD');
    const more = { directions: 8 as const, motion: motionOf(cloud) };
    return [
      layer('PSN', HAZARD_COPY.volcano, 'point', pointsOf(text('PSN'))),
      layer('OBS VA CLD', HAZARD_COPY.observed, 'area', pointsOf(cloud), more),
      ...[6, 12, 18].map((hours) => {
        const id = `FCST VA CLD +${hours} HR`;
        return layer(id, stepLabel(hours), 'area', pointsOf(text(id)));
      }),
    ];
  }
  if (type === 'TCA') {
    const ring = Number(/WI (\d+)NM/.exec(text('CB'))?.[1] ?? 0);
    const track = { isTrack: true };
    return [
      layer('OBS PSN', HAZARD_COPY.observed, 'point', pointsOf(text('OBS PSN')), {
        ring,
        ...track,
      }),
      ...[6, 12, 18, 24].map((hours) => {
        const id = `FCST PSN +${hours} HR`;
        return layer(id, stepLabel(hours), 'point', pointsOf(text(id)), track);
      }),
    ];
  }
  return [];
}

/** Time of an advisory some hours after its observation, like `25/2200Z`. */
function timeAfter(form: TacForm, hours: number): string {
  const text = (id: string) => fieldOf(form, id)?.text ?? '';
  const seen = /^(\d\d)\/(\d\d)(\d\d)Z/.exec(text('OBS VA DTG') || text('OBS PSN'));
  const issued = /^(\d{4})(\d\d)/.exec(text('DTG'));
  if (!seen || !issued) {
    return '';
  }
  const [day, hour, minute] = seen.slice(1).map(Number) as [number, number, number];
  const date = new Date(
    Date.UTC(Number(issued[1]), Number(issued[2]) - 1, day, hour + hours, minute),
  );
  const [, , now, time] = /^(.{8})(\d\d)T(\d\d:\d\d)/.exec(
    date.toISOString(),
  ) as RegExpExecArray;
  return `${now}/${(time as string).replace(':', '')}Z`;
}

/**
 * Write the corners or the position of a layer.
 * @param state - Form state
 * @param id - Layer
 * @param points - New points
 * @example
 * // movePoints(state, 'area', [[12, -60], [14, -58], [12, -56]]).tac;
 */
export function movePoints(state: FormState, id: string, points: Point[]): FormState {
  if (id === 'area') {
    return typeValue(state, id, areaText(points.map(writePoint)));
  }
  const form = formOf(state);
  const step = /\+(\d+) HR$/.exec(id);
  const start = step || id === 'OBS PSN' ? timeAfter(form, Number(step?.[1] ?? 0)) : '';
  const value = fieldOf(form, id)?.text ?? '';
  return typeValue(state, id, withPoints(value, points, start));
}

/**
 * Write the movement of a layer; a speed of 0 takes it away or writes `STNR`.
 * @param state - Form state
 * @param id - Layer
 * @param motion - New movement
 * @example
 * // moveLayer(state, 'area', { direction: 'E', knots: 15 }).tac;
 */
export function moveLayer(state: FormState, id: string, motion: Motion): FormState {
  const { direction, knots } = motion;
  const text = (name: string) => fieldOf(formOf(state), name)?.text ?? '';
  if (id === 'area') {
    const isMetric = text('mov').endsWith('KMH');
    const metric = Math.round((knots * KM_PER_NM) / 5) * 5;
    const speed = isMetric ? `${metric}KMH` : `${knots}KT`;
    return typeValue(state, 'mov', knots ? `${direction} ${speed}` : 'STNR');
  }
  const still = text(id).replace(/\s*MOV [NESW]{1,3} \d+(?:KT|KMH)/, '');
  return typeValue(state, id, knots ? `${still} MOV ${direction} ${knots}KT` : still);
}

/**
 * Write the radius of the cloud around a cyclone.
 * @example
 * // setRing(state, 200).tac;
 */
export function setRing(state: FormState, miles: number): FormState {
  const value = fieldOf(formOf(state), 'CB')?.text ?? '';
  return typeValue(state, 'CB', value.replace(/WI \d+NM/, `WI ${miles}NM`));
}
