/**
 * Map of a report on the form: what it shows, and what a drawing writes in the
 * report text.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-110]
 */
import { useState } from 'react';

import { withText } from '@/utils/tacForm/actions';
import { layersOf, moveLayer, movePoints, setRing } from '@/utils/tacForm/layers';
import { MapPad } from '../map/MapPad';
import type { FormView } from './formView';

/** Drawings that Undo can go back to. */
const HISTORY = 30;

/**
 * Map of a report with an area or positions.
 * @example
 * // <MapSection view={view} />
 */
export function MapSection({ view }: { view: FormView }) {
  const { control } = view;
  const { type, tac } = control.state;
  const [picked, setPicked] = useState<string | null>(null);
  const [past, setPast] = useState<string[]>([]);
  const layers = layersOf(type, control.form);
  const hasLayer = (id: string | null | undefined) =>
    layers.some((layer) => layer.id === id);
  const area = layers.find((layer) => layer.kind === 'area');
  // Each type with a map has at least one layer, so one of these is on the map.
  const choices = [control.focus, picked, area?.id, layers[0]?.id];
  const activeId = choices.find(hasLayer) as string;
  // The last text that differs from the report now.
  const before = past.map((text) => text !== tac).lastIndexOf(true);
  return (
    <MapPad
      layers={layers}
      activeId={activeId}
      canUndo={before >= 0}
      onPick={(id) => {
        setPicked(id);
        control.onFocus(id);
      }}
      onStart={() => setPast([...past, tac].slice(-HISTORY))}
      onPoints={(id, points) => control.act((state) => movePoints(state, id, points))}
      onMotion={(id, motion) => control.act((state) => moveLayer(state, id, motion))}
      onRing={(miles) => control.act((state) => setRing(state, miles))}
      onUndo={() => {
        const text = past[before] as string;
        setPast(past.slice(0, before));
        control.act((state) => withText(state, text, {}));
      }}
    />
  );
}
