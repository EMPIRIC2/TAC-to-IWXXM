/**
 * Step rows, recipient names and the sent log summary of the Dissemination
 * page, as the design's script computes them.
 * [Corpus: ui-style] [Corpus: fr FR-090..FR-097]
 */

import type { Contact, DissemChannel, SentLogEntry } from './disseminationApi';
import { utcTime } from './disseminationForms';
import { DC } from './disseminationPageCopy';

/**
 * Look of one step row.
 * @example
 * const _ = true;
 */
export interface StepMeta {
  /** Whether the step is open. */
  open: boolean;
  /** Whether the step is done. */
  done: boolean;
  /** Whether the step was passed but still needs something (To do). */
  todo: boolean;
  /** Left edge. */
  edge: 'ok' | 'info' | 'neutral' | 'warn';
  /** Tag colour. */
  tone: 'ok' | 'step' | 'neutral' | 'todo';
}

/**
 * Look of step `n` when step `current` is open. A passed step is Done only
 * when it is complete (step 1: a report is chosen; step 2: the heading has
 * every field); else it shows To do.
 *
 * @param n - Step number
 * @param current - Open step
 * @param complete - Whether the step has what it needs
 * @returns Look
 * @example
 * const _ = true;
 */
export function stepMeta(n: number, current: number, complete = true): StepMeta {
  if (n < current) {
    return complete
      ? { open: false, done: true, todo: false, edge: 'ok', tone: 'ok' }
      : { open: false, done: false, todo: true, edge: 'warn', tone: 'todo' };
  }
  if (n === current) {
    return { open: true, done: false, todo: false, edge: 'info', tone: 'step' };
  }
  return { open: false, done: false, todo: false, edge: 'neutral', tone: 'neutral' };
}

/**
 * Summary line of a step: its summary once reached, else "Not started yet."
 *
 * @param n - Step number
 * @param current - Open step
 * @param summary - Summary
 * @returns Line
 * @example
 * const _ = true;
 */
export function stepLine(n: number, current: number, summary: string): string {
  return n <= current ? summary : DC.notStarted;
}

/**
 * Channel name and recipient for the confirm dialog and the sent log.
 * @example
 * const _ = true;
 */
export interface Recipient {
  /** Channel name. */
  via: string;
  /** Recipient name. */
  to: string;
}

/**
 * Channel name and recipient.
 *
 * @param channel - Channel
 * @param contact - EDIS contact
 * @returns Names
 * @example
 * const _ = true;
 */
export function recipientFor(
  channel: DissemChannel,
  contact: Contact | undefined,
): Recipient {
  if (channel === 'wis2') {
    return { via: DC.wis2Name, to: DC.cfWis2To };
  }
  // Never the select placeholder: without a chosen contact the bulletin
  // goes to EDIS at RTH Washington, as the design shows.
  return { via: DC.edisName, to: contact ? contact.name : DC.cfEdisTo };
}

/**
 * Sent log summary, such as `1 sent today. Latest 18:02 UTC, accepted.`
 *
 * @param entries - Sent log, newest first
 * @returns Summary
 * @example
 * const _ = true;
 */
export function logSummary(entries: readonly SentLogEntry[]): string {
  const latest = entries[0];
  if (!latest) {
    return DC.nothingSent;
  }
  return `${entries.length} ${DC.sentToday} ${utcTime(latest.sent_at)} ${DC.utc}, ${latest.result.toLowerCase()}.`;
}

/**
 * Whether a delivery result means accepted.
 *
 * @param result - Result text
 * @returns True for accepted
 * @example
 * const _ = true;
 */
export function isAccepted(result: string): boolean {
  return result.toLowerCase() === DC.accepted;
}

/**
 * Inputs of {@link sentEntries}.
 * @example
 * const _ = true;
 */
export interface SentEntriesInput {
  /** Sent log from the API. */
  log: SentLogEntry[];
  /** Whether the review preview shows a send. */
  previewSent: boolean;
  /** Time of the preview send. */
  at: string;
  /** Heading line. */
  heading: string;
  /** Channel and recipient. */
  recipient: Recipient;
}

/**
 * Sent log rows: the API's rows, with a made-up first row only in the
 * dev review preview of the sent state.
 *
 * @param input - Inputs
 * @returns Rows, newest first
 * @example
 * const _ = true;
 */
export function sentEntries(input: SentEntriesInput): SentLogEntry[] {
  if (!input.previewSent) {
    return input.log;
  }
  const row: SentLogEntry = {
    sent_at: input.at,
    heading: input.heading,
    channel: input.recipient.via,
    recipient: input.recipient.to,
    result: DC.acceptedCap,
    sent_by: DC.sentByPreview,
  };
  return [row, ...input.log];
}
