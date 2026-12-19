/**
 * Fill a copy template and put the text that comes from people or the API
 * (station names, incident text) in `<bdi>`, so a right-to-left mark such
 * as U+202E inside it cannot turn the text after it around.
 * [Corpus: ui-style] [Corpus: fr FR-090..FR-097]
 */

import { Fragment, type ReactNode } from 'react';

/**
 * Fill `{slot}`s of a template; the values of `isolate` go in `<bdi>`.
 *
 * @param template - Copy text with `{slot}`s
 * @param values - Slot values
 * @param isolate - Slots whose values come from people or the API
 * @returns Nodes to render
 * @example
 * const _ = true;
 */
export function fillIsolated(
  template: string,
  values: Record<string, string | number>,
  isolate: readonly string[],
): ReactNode[] {
  return template.split(/(\{\w+\})/).map((part, i) => {
    const key = /^\{(\w+)\}$/.exec(part)?.[1];
    if (key === undefined || !(key in values)) {
      return <Fragment key={i}>{part}</Fragment>;
    }
    const text = String(values[key]);
    return isolate.includes(key) ? (
      <bdi key={i}>{text}</bdi>
    ) : (
      <Fragment key={i}>{text}</Fragment>
    );
  });
}
