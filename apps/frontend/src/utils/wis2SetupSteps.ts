/**
 * Step states, summary lines and the verdict of the WIS2 setup page, worked
 * out from the saved setup as the design script does. The connection step is
 * never done: there is no connection to the CMO node yet, so the page never
 * shows the Connected state.
 * [Corpus: fr FR-097] [Corpus: ui-style] [Corpus: dissemination-posture]
 */

import { BetaApiError } from './betaApi';
import { BETA_LOAD_FAILED } from './betaPagesCopy';
import type { Wis2Format, Wis2Setup } from './wis2SetupApi';
import type { Wis2StepId } from './wis2SetupForm';
import { WIS2_TEXT, wis2Fill } from './wis2SetupCopy';

/**
 * State tag of a step.
 * @example
 * const _ = true;
 */
export type Wis2StepState = 'done' | 'todo' | 'optional';

/**
 * How one step row looks.
 * @example
 * const _ = true;
 */
export interface Wis2StepView {
  /** State tag. */
  state: Wis2StepState;
  /** Summary line. */
  line: string;
}

/**
 * Verdict panel text.
 * @example
 * const _ = true;
 */
export interface Wis2Verdict {
  /** Big line. */
  head: string;
  /** Next step sentence. */
  sub: string;
  /** Button text. */
  action: string;
  /** Step the button opens. */
  next: Wis2StepId;
}

const PRODUCT_LABEL: Record<string, string> = {
  metar_speci: WIS2_TEXT.productMetarSpeci,
  metar: 'METAR',
  speci: 'SPECI',
  taf: WIS2_TEXT.productTaf,
  sigmet: WIS2_TEXT.productSigmet,
};

const PRODUCT_LINE: Record<string, string[]> = {
  metar_speci: ['METAR', 'SPECI'],
  taf: ['TAF'],
  sigmet: ['SIGMET'],
};

const FORMAT_LABEL: Record<Wis2Format, string> = {
  iwxxm_tac: WIS2_TEXT.formatIwxxmTac,
  iwxxm: WIS2_TEXT.formatIwxxm,
  tac: WIS2_TEXT.formatTac,
};

/**
 * Name of a product for the operator.
 *
 * @param product - Product value from the API
 * @returns Label
 * @example
 * const _ = true;
 */
export function productLabel(product: string): string {
  return PRODUCT_LABEL[product] ?? product.toUpperCase();
}

/**
 * Name of a report form.
 *
 * @param format - Format value
 * @returns Label
 * @example
 * const _ = true;
 */
export function formatLabel(format: Wis2Format): string {
  return FORMAT_LABEL[format];
}

/**
 * Join words as "A, B and C".
 *
 * @param words - Words
 * @returns Text
 * @example
 * const _ = true;
 */
export function joinAnd(words: readonly string[]): string {
  if (words.length <= 1) {
    return words.join('');
  }
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/**
 * Station part of the step 3 line.
 *
 * @param stations - Saved stations
 * @returns Text
 * @example
 * const _ = true;
 */
export function stationsLine(stations: 'all' | string[]): string {
  if (stations === 'all') {
    return WIS2_TEXT.stationsAllLine;
  }
  return stations.length === 1
    ? WIS2_TEXT.stationsOne
    : wis2Fill(WIS2_TEXT.stationsMany, { n: stations.length });
}

/**
 * Step 3 summary when done, such as "METAR, SPECI and TAF · IWXXM and TAC · 1 station".
 *
 * @param setup - Saved setup
 * @returns Text
 * @example
 * const _ = true;
 */
export function publishLine(setup: Wis2Setup): string {
  const words = setup.publish.products.flatMap(
    (product) => PRODUCT_LINE[product] ?? [],
  );
  return [
    joinAnd(words),
    formatLabel(setup.publish.format),
    stationsLine(setup.publish.stations),
  ].join(' · ');
}

/**
 * Rows of the four steps.
 *
 * @param setup - Saved setup
 * @returns Views by step id
 * @example
 * const _ = true;
 */
export function stepViews(setup: Wis2Setup): Record<Wis2StepId, Wis2StepView> {
  const centreDone = setup.steps.centre === 'done';
  const publishDone = setup.steps.publish === 'done';
  const catalogueDone = setup.steps.catalogue === 'done';
  return {
    s1: {
      state: centreDone ? 'done' : 'todo',
      line: centreDone
        ? wis2Fill(WIS2_TEXT.step1Line, { country: setup.country, id: setup.centre_id })
        : WIS2_TEXT.step1Todo,
    },
    s2: { state: 'todo', line: WIS2_TEXT.step2Line },
    s3: {
      state: publishDone ? 'done' : 'todo',
      line: publishDone ? publishLine(setup) : WIS2_TEXT.step3Todo,
    },
    s4: {
      state: catalogueDone ? 'done' : 'optional',
      line: catalogueDone ? setup.catalogue.title : WIS2_TEXT.step4Line,
    },
  };
}

/**
 * Step to open first: the first step that is To do.
 *
 * @param setup - Saved setup
 * @returns Step id
 * @example
 * const _ = true;
 */
export function defaultOpenStep(setup: Wis2Setup): Wis2StepId {
  return setup.steps.centre === 'done' ? 's2' : 's1';
}

/**
 * Verdict text. Only the "Not connected yet" form exists while there is no
 * connection to the CMO node.
 *
 * @param setup - Saved setup
 * @returns Verdict
 * @example
 * const _ = true;
 */
export function wis2Verdict(setup: Wis2Setup): Wis2Verdict {
  const centreDone = setup.steps.centre === 'done';
  const done = Number(centreDone) + Number(setup.steps.publish === 'done');
  const n = centreDone ? 2 : 1;
  return {
    head: wis2Fill(WIS2_TEXT.verdictHead, { done }),
    sub: centreDone ? WIS2_TEXT.verdictNext2 : WIS2_TEXT.verdictNext1,
    action: wis2Fill(WIS2_TEXT.verdictGo, { n }),
    next: centreDone ? 's2' : 's1',
  };
}

/**
 * Time of the last save as HH:MM in UTC.
 *
 * @param updatedAt - ISO time, or null
 * @returns HH:MM, or undefined when never saved or unreadable
 * @example
 * const _ = true;
 */
export function savedTime(updatedAt: string | null): string | undefined {
  if (!updatedAt) {
    return undefined;
  }
  const date = new Date(updatedAt);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString().slice(11, 16);
}

/**
 * Words for a failed save.
 *
 * @param error - Caught value
 * @returns Message
 * @example
 * const _ = true;
 */
export function saveErrorText(error: unknown): string {
  if (!(error instanceof BetaApiError)) {
    return WIS2_TEXT.errorSave;
  }
  if (error.status === 401) {
    return WIS2_TEXT.error401;
  }
  if (error.status === 413) {
    return WIS2_TEXT.error413;
  }
  if (error.status === 422) {
    return wis2Fill(WIS2_TEXT.error422, { detail: error.message });
  }
  return WIS2_TEXT.errorSave;
}

/**
 * Words for a failed load.
 *
 * @param error - Caught value
 * @returns Message
 * @example
 * const _ = true;
 */
export function loadErrorText(error: unknown): string {
  return error instanceof BetaApiError && error.status === 401
    ? WIS2_TEXT.error401
    : BETA_LOAD_FAILED;
}
