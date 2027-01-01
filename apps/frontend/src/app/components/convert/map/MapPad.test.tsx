/**
 * TC-UFB-060 / TC-UFB-061 — the drawing map with a pointer and with the
 * keyboard. Every change goes to the owner of the points.
 * [Corpus: tests TC-UFB-060 TC-UFB-061] [Corpus: fr FR-110]
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { MapPadProps } from '@/hooks/useMapPad';
import { fitView, sizeFor, toPixel } from '@/utils/mapView';
import { writePoint, type Point } from '@/utils/tacForm/corners';
import type { MapLayer, Motion } from '@/utils/tacForm/layers';
import { MapPad } from './MapPad';

const SIZE = sizeFor(760);
const DIAMOND: Point[] = [
  [12, -60],
  [14, -58],
  [12, -56],
  [10, -58],
];
const area = (points: Point[], extra: Partial<MapLayer> = {}): MapLayer => ({
  id: 'area',
  label: 'Area',
  kind: 'area',
  points,
  motion: { direction: 'W', knots: 10 },
  directions: 16,
  ring: 0,
  isTrack: false,
  ...extra,
});
const spot = (points: Point[], extra: Partial<MapLayer> = {}): MapLayer =>
  area(points, { id: 'spot', label: 'Volcano', kind: 'point', motion: null, ...extra });

/** The map with an owner that keeps the points. */
function setup(layers: MapLayer[], props: Partial<MapPadProps> = {}) {
  const calls = {
    onPick: vi.fn(),
    onStart: vi.fn(),
    onMotion: vi.fn<(id: string, motion: Motion) => void>(),
    onRing: vi.fn(),
    onUndo: vi.fn(),
  };
  let now = layers;
  function Host() {
    const [state, setState] = useState(layers);
    now = state;
    return (
      <MapPad
        layers={state}
        activeId={(layers[0] as MapLayer).id}
        canUndo
        {...calls}
        onPoints={(id, points) =>
          setState((all) =>
            all.map((one) => (one.id === id ? { ...one, points } : one)),
          )
        }
        {...props}
      />
    );
  }
  const view = fitView(layers, SIZE);
  const { unmount } = render(<Host />);
  return {
    ...calls,
    unmount,
    points: () => (now[0] as MapLayer).points,
    texts: () => (now[0] as MapLayer).points.map(writePoint),
    at: (point: Point) => {
      const [clientX, clientY] = toPixel(point, view, SIZE);
      return { clientX, clientY, button: 0 };
    },
  };
}
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const map = () => screen.getByRole('group', { name: /^Map\./ });
const land = () => map().querySelector('.tf-map__land')?.getAttribute('d');
interface Place {
  clientX: number;
  clientY: number;
}

/** Pull something from one place to another. */
function drag(target: Element, from: Place, to: Place) {
  fireEvent.pointerDown(target, { ...from, button: 0 });
  fireEvent.pointerMove(document, to);
  fireEvent.pointerUp(document, to);
}

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
    ...SIZE,
    left: 0,
    top: 0,
  } as DOMRect);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('AC18 drawing with a pointer', () => {
  it('moves one corner and no other', () => {
    const pad = setup([area(DIAMOND)]);
    drag(button(/^Corner 2,/), pad.at([14, -58]), pad.at([15, -58]));
    expect(pad.texts()).toEqual([
      'N1200 W06000',
      'N1500 W05800',
      'N1200 W05600',
      'N1000 W05800',
    ]);
    expect(pad.onStart).toHaveBeenCalledTimes(1);
    expect(button(/^Corner 2, N1500/)).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('N1500 W05800')).toBeInTheDocument();
  });

  it('does not take a small shake or another button for a drag', () => {
    const pad = setup([area(DIAMOND)]);
    const corner = button(/^Corner 2,/);
    const from = pad.at([14, -58]);
    drag(corner, from, { ...from, clientX: from.clientX + 2 });
    fireEvent.pointerDown(corner, { ...from, button: 2 });
    fireEvent.pointerMove(document, pad.at([15, -58]));
    expect(pad.points()).toEqual(DIAMOND);
  });

  it('moves the whole area', () => {
    const pad = setup([area(DIAMOND)]);
    drag(button(/^Area\. Arrow/), pad.at([12, -58]), pad.at([13, -57]));
    expect(pad.texts()[0]).toBe('N1300 W05900');
    expect(pad.texts()[3]).toBe('N1100 W05700');
  });

  it('adds a corner from a small dot', () => {
    const pad = setup([area(DIAMOND)]);
    const dots = screen.getAllByTestId('map-between');
    expect(dots).toHaveLength(4);
    drag(dots[0] as Element, pad.at([13, -59]), pad.at([14, -60]));
    expect(pad.texts()).toHaveLength(5);
    expect(pad.texts()[1]).toBe('N1400 W06000');
  });

  it('puts a shape where it is dropped, and shows it on the way', () => {
    const pad = setup([area([])]);
    const shape = button('Add triangle to the map');
    fireEvent.pointerDown(shape, { clientX: 0, clientY: 0, button: 0 });
    fireEvent.pointerMove(document, { clientX: 300, clientY: 200 });
    expect(screen.getByTestId('map-ghost')).toBeInTheDocument();
    fireEvent.pointerMove(document, { clientX: 2000, clientY: 200 });
    expect(screen.queryByTestId('map-ghost')).toBeNull();
    fireEvent.pointerUp(document, { clientX: 2000, clientY: 200 });
    expect(pad.points()).toEqual([]);
    drag(shape, { clientX: 0, clientY: 0 }, { clientX: 300, clientY: 200 });
    expect(pad.points()).toHaveLength(3);
  });

  it('puts a shape in the middle on a click', () => {
    const pad = setup([area([])]);
    drag(
      button('Add four sides to the map'),
      { clientX: 1, clientY: 1 },
      { clientX: 1, clientY: 1 },
    );
    expect(pad.points()).toHaveLength(4);
  });

  it('puts a position on the map', () => {
    const pad = setup([spot([])]);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Drag the position onto the map.',
    );
    const shape = button('Add volcano to the map');
    fireEvent.pointerDown(shape, { clientX: 0, clientY: 0, button: 0 });
    fireEvent.pointerMove(document, { clientX: 380, clientY: 213 });
    expect(screen.getByTestId('map-ghost')).toBeInTheDocument();
    fireEvent.pointerUp(document, { clientX: 380, clientY: 213 });
    expect(pad.texts()).toEqual(['N1400 W06200']);
    expect(screen.queryByRole('button', { name: /^Add/ })).toBeNull();
  });

  it('pulls the arrow and the size of the cloud', () => {
    const pad = setup([area(DIAMOND)]);
    const middle = pad.at([12, -58]);
    drag(button(/^Movement/), middle, { ...middle, clientX: middle.clientX + 44 });
    expect(pad.onMotion).toHaveBeenLastCalledWith('area', {
      direction: 'E',
      knots: 10,
    });
    pad.unmount();
    const cyclone = setup([spot([[27, -73]], { ring: 250 })]);
    const far = { clientX: 700, clientY: 213 };
    drag(button(/^Cloud radius, 250/), far, { ...far, clientX: 720 });
    expect(cyclone.onRing.mock.lastCall?.[0]).toBeGreaterThan(200);
  });

  it('moves the view with a mouse, and lets a finger scroll the page', () => {
    const pad = setup([area(DIAMOND)]);
    const before = land();
    const from = { clientX: 50, clientY: 50 };
    fireEvent.pointerDown(map(), { ...from, button: 0, pointerType: 'touch' });
    fireEvent.pointerMove(document, { clientX: 150, clientY: 90 });
    expect(land()).toBe(before);
    drag(map(), from, { clientX: 150, clientY: 90 });
    expect(land()).not.toBe(before);
    expect(pad.points()).toEqual(DIAMOND);
  });

  it('stops a drag when the map goes away', () => {
    const pad = setup([area(DIAMOND)]);
    fireEvent.pointerDown(button(/^Corner 1,/), pad.at([12, -60]));
    pad.unmount();
    fireEvent.pointerMove(document, pad.at([15, -60]));
    expect(pad.points()).toEqual(DIAMOND);
  });
});

describe('AC19 drawing with the keyboard', () => {
  it('moves a corner by 10 minutes', () => {
    const pad = setup([area(DIAMOND)]);
    fireEvent.keyDown(button(/^Corner 1,/), { key: 'ArrowRight' });
    expect(pad.texts()[0]).toBe('N1200 W05950');
    fireEvent.keyDown(button(/^Corner 1,/), { key: 'ArrowDown' });
    expect(pad.texts()[0]).toBe('N1150 W05950');
    expect(pad.onStart).toHaveBeenCalledTimes(2);
  });

  it('moves a position by 5 minutes', () => {
    const pad = setup([spot([[54.05, 159.45]])]);
    fireEvent.keyDown(button(/^Volcano, N5403/), { key: 'ArrowUp' });
    expect(pad.texts()).toEqual(['N5410 E15927']);
  });

  it('moves the whole area, turns the arrow and changes the size', () => {
    const pad = setup([area(DIAMOND)]);
    fireEvent.keyDown(button(/^Area\. Arrow/), { key: 'ArrowLeft' });
    expect(pad.texts()[0]).toBe('N1200 W06010');
    fireEvent.keyDown(button(/^Movement, W 10/), { key: 'ArrowUp' });
    expect(pad.onMotion).toHaveBeenCalledWith('area', { direction: 'W', knots: 15 });
    pad.unmount();
    const cyclone = setup([spot([[27, -73]], { ring: 250 })]);
    fireEvent.keyDown(button(/^Cloud radius/), { key: 'ArrowUp' });
    expect(cyclone.onRing).toHaveBeenCalledWith(260);
  });

  it('removes a corner, but keeps three', () => {
    const pad = setup([area(DIAMOND)]);
    fireEvent.keyDown(button(/^Corner 4,/), { key: 'Delete' });
    expect(pad.points()).toHaveLength(3);
    fireEvent.keyDown(button(/^Corner 3,/), { key: 'Backspace' });
    expect(pad.points()).toHaveLength(3);
    fireEvent.keyDown(button(/^Corner 3,/), { key: 'a' });
    expect(pad.points()).toHaveLength(3);
  });

  it('adds and removes a corner with buttons', () => {
    const pad = setup([area(DIAMOND.slice(0, 3))]);
    expect(screen.queryByRole('button', { name: 'Add corner' })).toBeNull();
    fireEvent.pointerDown(button(/^Corner 1,/), pad.at([12, -60]));
    fireEvent.pointerUp(document, pad.at([12, -60]));
    expect(screen.queryByRole('button', { name: 'Remove corner' })).toBeNull();
    fireEvent.click(button('Add corner'));
    expect(pad.texts()[1]).toBe('N1300 W05900');
    fireEvent.click(button('Remove corner'));
    expect(pad.points()).toEqual(DIAMOND.slice(0, 3));
  });

  it('adds a shape with Enter and Space only', () => {
    const pad = setup([area([])]);
    fireEvent.keyDown(button('Add band to the map'), { key: 'Tab' });
    expect(pad.points()).toEqual([]);
    fireEvent.keyDown(button('Add band to the map'), { key: ' ' });
    expect(pad.points()).toHaveLength(4);
    fireEvent.keyDown(button('Add triangle to the map'), { key: 'Enter' });
    expect(pad.points()).toHaveLength(3);
  });

  it('moves and zooms the view, and fits it again', () => {
    setup([area(DIAMOND)]);
    const before = land();
    fireEvent.keyDown(map(), { key: 'ArrowRight' });
    expect(land()).not.toBe(before);
    fireEvent.click(button('Fit the drawing'));
    expect(land()).toBe(before);
    fireEvent.click(button('Zoom in'));
    const close = land();
    fireEvent.click(button('Zoom out'));
    expect(land()).not.toBe(close);
  });

  it('gives everything that can be moved a name', () => {
    setup([area(DIAMOND)]);
    const handles = map().querySelectorAll('[tabindex="0"]');
    expect(handles).toHaveLength(6);
    for (const handle of handles) {
      expect(handle).toHaveAccessibleName(/[aA]rrow keys/);
    }
  });
});

describe('AC18 layers and hints', () => {
  it('picks a layer by its button or its drawing', () => {
    const other = area(
      [
        [16, -60],
        [17, -59],
        [16, -58],
      ],
      { id: 'later', label: '+6 h' },
    );
    const pad = setup([area(DIAMOND), other, spot([[11, -62]])]);
    fireEvent.click(button('+6 h'));
    expect(pad.onPick).toHaveBeenCalledWith('later');
    fireEvent.pointerDown(screen.getAllByTestId('map-other')[1] as Element);
    expect(pad.onPick).toHaveBeenLastCalledWith('spot');
  });

  it('undoes and clears', () => {
    const pad = setup([area(DIAMOND)]);
    fireEvent.click(button('Undo drawing'));
    expect(pad.onUndo).toHaveBeenCalled();
    fireEvent.click(button('Clear drawing'));
    expect(pad.points()).toEqual([]);
    expect(button('Clear drawing')).toBeDisabled();
  });

  it.each([
    [area([]), 'Drag a shape onto the map.'],
    [area(DIAMOND.slice(0, 2)), 'Drag a shape onto the map.'],
    [area(DIAMOND), '4 corners. Drag a corner, the area, or a small dot to add one.'],
    [
      area([DIAMOND[0], DIAMOND[2], DIAMOND[1], DIAMOND[3]] as Point[]),
      'The edges cross. Drag a corner to fix it.',
    ],
    [
      area(
        Array.from({ length: 8 }, (_, index) => {
          const angle = (index * Math.PI) / 4;
          return [12 + 2 * Math.sin(angle), -58 + 2 * Math.cos(angle)] as const;
        }),
      ),
      '8 corners. More than 7: remove some if you can.',
    ],
    [spot([[27, -73]]), 'Drag the dot to move it.'],
    [
      spot([[27, -73]], { ring: 250 }),
      'Drag the dot to move it, or the ring to change its size.',
    ],
  ])('says what to do next', (layer, hint) => {
    setup([layer]);
    expect(screen.getByRole('status')).toHaveTextContent(hint);
  });

  it.each([
    [{ direction: 'W', knots: 0 }, 'Not moving'],
    [null, 'Drag for movement'],
  ])('shows an area that does not move', (motion, words) => {
    setup([area(DIAMOND, { motion })]);
    expect(screen.getByText(words)).toBeInTheDocument();
  });

  it('keeps the name of a corner at the top inside the map', () => {
    setup([area(DIAMOND)]);
    fireEvent.pointerDown(button(/^Corner 2,/), { clientX: 1, clientY: 1, button: 0 });
    for (let index = 0; index < 4; index += 1) {
      fireEvent.keyDown(map(), { key: 'ArrowDown' });
    }
    act(() => undefined);
    expect(screen.getByText('N1400 W05800')).toBeInTheDocument();
  });

  it('uses the width of its box', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(1000);
    setup([area(DIAMOND)]);
    expect(map()).toHaveAttribute('viewBox', '0 0 1000 480');
  });
});
