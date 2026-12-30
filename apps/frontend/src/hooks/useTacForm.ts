/**
 * State of the report form. The report text is the only copy of the report:
 * a text that comes from outside starts the form again.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import { useEffect, useRef, useState, type RefObject } from 'react';

import {
  formOf,
  startState,
  UNDO_TARGET,
  type FormState,
} from '@/utils/tacForm/actions';
import type { FormReportType, TacForm } from '@/utils/tacForm/types';
import { pathOf } from '@/utils/tacForm/types';

/**
 * What the form components get.
 * @example
 * // const { form, act, go } = useTacForm(root, 'METAR', tac, setTac);
 */
export interface TacFormControl {
  state: FormState;
  form: TacForm;
  /** Field in use, or null. */
  focus: string | null;
  /** Open part of a TAF: -1 for the base forecast, or null. */
  row: number | null;
  /** Run an action on the state. */
  act: (action: (state: FormState) => FormState) => void;
  /** Move to a field. */
  go: (id: string) => void;
  onFocus: (id: string) => void;
  setRow: (row: number | null) => void;
}

/**
 * Id of the input of a field.
 * @example
 * // inputId('FCST PSN +6 HR'); // 'tac-FCST-PSN-6-HR'
 */
export function inputId(id: string): string {
  return `tac-${id.replace(/\W+/g, '-')}`;
}

/** Part of a TAF that shows a field; the heading does not open one. */
function rowOf(type: FormReportType, id: string): number | null {
  const { row, name } = pathOf(id);
  const isHeading =
    type !== 'TAF' || ['station', 'time', 'valid', UNDO_TARGET].includes(name);
  return isHeading ? null : (row ?? -1);
}

/** Put the cursor at the end of a field, when the page has it. */
function moveTo(root: HTMLElement | null, id: string): void {
  const input = root?.querySelector<HTMLInputElement>(`#${inputId(id)}`);
  input?.focus();
  // The Undo button has no text.
  input?.setSelectionRange?.(input.value.length, input.value.length);
}

/**
 * State and actions of the form.
 * @param root - Element with the fields
 * @param type - Report type
 * @param tac - Report text
 * @param onChange - Gets each new text
 * @param startAt - Field to start at
 * @example
 * // const control = useTacForm(root, 'METAR', tac, setTac);
 */
export function useTacForm(
  root: RefObject<HTMLDivElement>,
  type: FormReportType,
  tac: string,
  onChange: (tac: string) => void,
  startAt: string | null = null,
): TacFormControl {
  const [stored, setStored] = useState(() => startState(type, tac));
  const [focus, setFocus] = useState<string | null>(startAt);
  const [row, setRow] = useState<number | null>(
    startAt === null ? -1 : rowOf(type, startAt),
  );
  const wanted = useRef<string | null>(startAt);

  const isOwn = stored.type === type && stored.tac === tac;
  const state = isOwn ? stored : startState(type, tac, stored.units);

  useEffect(() => {
    if (wanted.current) {
      const id = wanted.current;
      wanted.current = null;
      moveTo(root.current, id);
    }
  });

  const go = (id: string) => {
    wanted.current = id;
    setFocus(id === UNDO_TARGET ? null : id);
    setRow((now) => rowOf(type, id) ?? now);
  };
  const act = (action: (now: FormState) => FormState) => {
    const next = action(state);
    if (next === state) {
      return;
    }
    const { target } = next;
    const isChanged = next.tac !== state.tac;
    setStored({ ...next, target: null });
    if (isChanged) {
      onChange(next.tac);
    }
    if (target) {
      go(target);
    }
  };
  return {
    state,
    form: formOf(state),
    focus,
    row,
    act,
    go,
    onFocus: setFocus,
    setRow,
  };
}
