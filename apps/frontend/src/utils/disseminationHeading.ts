/**
 * Bulletin heading logic of the Dissemination page: values after the
 * operator's overrides, field tags, heading lines, bulletin text, the WIS2
 * link and the draft body. The heading is `T1T2A1A2ii CCCC YYGGgg [BBB]`;
 * NNNN never goes into IWXXM, and EDIS takes TAC only.
 * [Corpus: dissemination-posture §Key Findings 8] [Corpus: fr FR-090..FR-097]
 */

import type {
  DissemChannel,
  DissemFormat,
  DissemReport,
  DraftPayload,
  HeadingField,
  HeadingResult,
  HeadingValues,
} from './disseminationApi';
import { DC } from './disseminationPageCopy';
import { bulletinLine } from './disseminationReports';

/** Heading fields in heading order. */
export const HEADING_FIELDS: readonly HeadingField[] = [
  't1t2',
  'a1a2',
  'ii',
  'cccc',
  'yygggg',
  'bbb',
];

/** Fields that every heading needs. */
const REQUIRED: readonly HeadingField[] = ['t1t2', 'a1a2', 'ii', 'cccc', 'yygggg'];

const WIDTH: Record<HeadingField, number> = {
  t1t2: 2,
  a1a2: 2,
  ii: 2,
  cccc: 4,
  yygggg: 6,
  bbb: 3,
};
const SPACE_BEFORE: ReadonlySet<HeadingField> = new Set(['cccc', 'yygggg', 'bbb']);
const IWXXM_T1T2: Record<string, string> = { SA: 'LA', SP: 'LP', FT: 'LT', FC: 'LC' };

/**
 * Values the operator typed, by field.
 * @example
 * const _ = true;
 */
export type HeadingEdits = Partial<Record<HeadingField, string>>;

/**
 * Tag of one heading field.
 * @example
 * const _ = true;
 */
export type FieldTag = 'auto' | 'over' | 'optional' | 'missing';

/**
 * Send state of step 3.
 * @example
 * const _ = true;
 */
export type SendState = 'none' | 'ready' | 'confirm' | 'sent';

/**
 * One part of a drawn heading.
 * @example
 * const _ = true;
 */
export interface HeadingPart {
  /** Field. */
  field: HeadingField;
  /** Text, or dashes when empty. */
  text: string;
  /** Whether the operator changed it. */
  over: boolean;
  /** Space before the part. */
  before: string;
}

/**
 * Trim and upper-case a field value.
 *
 * @param value - Raw value
 * @returns Normalised text, possibly empty
 * @example
 * const _ = true;
 */
export function normField(value: string | null | undefined): string {
  return (value ?? '').trim().toUpperCase();
}

/**
 * Heading values after the operator's changes.
 *
 * @param base - Heading builder answer
 * @param edits - Operator values
 * @returns Values
 * @example
 * const _ = true;
 */
export function effectiveValues(
  base: HeadingResult | null,
  edits: HeadingEdits,
): HeadingValues {
  const values = {} as HeadingValues;
  for (const field of HEADING_FIELDS) {
    const raw = field in edits ? edits[field] : base?.[field];
    values[field] = normField(raw) || null;
  }
  return values;
}

/**
 * Text to show in each input: the operator's text, else the builder's value.
 *
 * @param base - Heading builder answer
 * @param edits - Operator values
 * @returns Text by field
 * @example
 * const _ = true;
 */
export function shownValues(
  base: HeadingResult | null,
  edits: HeadingEdits,
): Record<HeadingField, string> {
  const shown = {} as Record<HeadingField, string>;
  for (const field of HEADING_FIELDS) {
    shown[field] = edits[field] ?? base?.[field] ?? '';
  }
  return shown;
}

/**
 * Fields whose value differs from the heading builder's value.
 *
 * @param base - Heading builder answer
 * @param edits - Operator values
 * @returns Overridden fields
 * @example
 * const _ = true;
 */
export function overriddenFields(
  base: HeadingResult | null,
  edits: HeadingEdits,
): HeadingField[] {
  return HEADING_FIELDS.filter(
    (field) => field in edits && normField(edits[field]) !== normField(base?.[field]),
  );
}

/**
 * Tag of one field.
 *
 * @param field - Field
 * @param value - Current value
 * @param over - Whether the operator changed it
 * @returns Tag
 * @example
 * const _ = true;
 */
export function fieldTag(
  field: HeadingField,
  value: string | null,
  over: boolean,
): FieldTag {
  if (over) {
    return 'over';
  }
  if (field === 'bbb') {
    return 'optional';
  }
  return value ? 'auto' : 'missing';
}

/**
 * IWXXM data type for a TAC data type.
 *
 * @param t1t2 - TAC data type
 * @returns IWXXM data type, or null
 * @example
 * const _ = true;
 */
export function iwxxmT1t2(t1t2: string | null): string | null {
  return IWXXM_T1T2[t1t2 ?? ''] ?? null;
}

/**
 * Parts of a heading to draw.
 *
 * @param values - Heading values
 * @param overrides - Overridden fields
 * @param iwxxm - Draw the IWXXM heading
 * @returns Parts
 * @example
 * const _ = true;
 */
export function headingParts(
  values: HeadingValues,
  overrides: readonly HeadingField[],
  iwxxm = false,
): HeadingPart[] {
  const fields = values.bbb ? HEADING_FIELDS : REQUIRED;
  return fields.map((field) => {
    const raw = field === 't1t2' && iwxxm ? iwxxmT1t2(values.t1t2) : values[field];
    return {
      field,
      text: raw ?? '-'.repeat(WIDTH[field]),
      over: overrides.includes(field),
      before: SPACE_BEFORE.has(field) ? ' ' : '',
    };
  });
}

/**
 * Heading as one line.
 *
 * @param values - Heading values
 * @param iwxxm - IWXXM heading
 * @returns Line
 * @example
 * const _ = true;
 */
export function headingLine(values: HeadingValues, iwxxm = false): string {
  return headingParts(values, [], iwxxm)
    .map((part) => part.before + part.text)
    .join('');
}

/**
 * Whether every required field has a value.
 *
 * @param values - Heading values
 * @returns True when complete
 * @example
 * const _ = true;
 */
export function isHeadingComplete(values: HeadingValues): boolean {
  return REQUIRED.every((field) => Boolean(values[field]));
}

/**
 * Summary of step 2.
 *
 * @param values - Heading values
 * @param overrides - Number of overridden fields
 * @returns Summary
 * @example
 * const _ = true;
 */
export function headingSummary(values: HeadingValues, overrides: number): string {
  if (!isHeadingComplete(values)) {
    return DC.headingIncomplete;
  }
  const line = headingLine(values);
  if (overrides === 0) {
    return line;
  }
  return `${line} · ${overrides} ${overrides === 1 ? DC.override : DC.overrides}`;
}

/**
 * TAC bulletin text: the heading, then each report. No NNNN.
 *
 * @param values - Heading values
 * @param reports - Reports
 * @returns Text
 * @example
 * const _ = true;
 */
export function bulletinText(
  values: HeadingValues,
  reports: readonly DissemReport[],
): string {
  return [headingLine(values), ...reports.map(bulletinLine)].join('\n');
}

/**
 * WIS2 topic leaf that fits the first report.
 *
 * @param reports - Chosen reports
 * @returns `taf` or `metar`
 * @example
 * const _ = true;
 */
function topicLeaf(reports: readonly DissemReport[]): 'metar' | 'taf' {
  return reports[0]?.product === 'TAF' ? 'taf' : 'metar';
}

/**
 * Full WIS2 topic to use: the chosen one when WIS2 setup still offers it,
 * else the offered topic that fits the first report, else the first
 * offered topic. Null when WIS2 setup offers none (no centre-id yet).
 *
 * @param chosen - Topic the operator chose or a draft kept, or null
 * @param topics - Full topics from WIS2 setup
 * @param reports - Chosen reports
 * @returns Topic, or null
 * @example
 * const _ = true;
 */
export function pickTopic(
  chosen: string | null,
  topics: readonly string[],
  reports: readonly DissemReport[],
): string | null {
  if (chosen && topics.includes(chosen)) {
    return chosen;
  }
  const leaf = `/${topicLeaf(reports)}`;
  return topics.find((topic) => topic.endsWith(leaf)) ?? topics[0] ?? null;
}

/**
 * Short form of a full topic for display: `…/data/recommended/…/metar`.
 *
 * @param topic - Full topic
 * @returns Topic from `/data/` on, after an ellipsis
 * @example
 * const _ = true;
 */
export function topicLabel(topic: string): string {
  const at = topic.indexOf('/data/');
  return at < 0 ? topic : `…${topic.slice(at)}`;
}

/**
 * Link the bulletin will have on the WIS2 node after publishing.
 *
 * @param values - Heading values
 * @param topic - WIS2 topic, or null when there is none yet
 * @param format - Format
 * @param reports - Chosen reports, for the leaf when there is no topic
 * @returns Link (the node address is still an owner to-do)
 * @example
 * const _ = true;
 */
export function wis2Link(
  values: HeadingValues,
  topic: string | null,
  format: DissemFormat,
  reports: readonly DissemReport[] = [],
): string {
  const leaf = topic ? (topic.endsWith('/taf') ? 'taf' : 'metar') : topicLeaf(reports);
  const [tt, aa, ii, cccc, time] = headingParts(values, []).map((part) => part.text);
  const ext = format === 'tac' ? 'txt' : 'xml';
  return `https://[cmo-wis2-node]/data/…/aviation/${leaf}/${tt}${aa}${ii}_${cccc}_${time}.${ext}`;
}

/**
 * Whether the channel cannot take the format: EDIS takes TAC only.
 *
 * @param channel - Channel
 * @param format - Format
 * @returns True when blocked
 * @example
 * const _ = true;
 */
export function edisBlocked(channel: DissemChannel, format: DissemFormat): boolean {
  return channel === 'edis' && format !== 'tac';
}

/**
 * Inputs of {@link buildDraftPayload}.
 * @example
 * const _ = true;
 */
export interface DraftInputs {
  /** Chosen reports. */
  reports: DissemReport[];
  /** Format. */
  format: DissemFormat;
  /** Heading values. */
  values: HeadingValues;
  /** Overridden fields. */
  overrides: HeadingField[];
  /** Channel. */
  channel: DissemChannel;
  /** EDIS contact. */
  contactId: string | null;
  /** Full WIS2 topic, or null when WIS2 setup has no centre-id. */
  topic: string | null;
  /** EDIS subject. */
  subject: string;
}

/**
 * Draft body from the page state.
 *
 * @param input - Page state
 * @returns Draft body
 * @example
 * const _ = true;
 */
export function buildDraftPayload(input: DraftInputs): DraftPayload {
  const edis = input.channel === 'edis';
  return {
    title: isHeadingComplete(input.values) ? headingLine(input.values) : DC.untitled,
    reports: input.reports,
    format: input.format,
    heading: input.values,
    overrides: input.overrides,
    channel: input.channel,
    contact_id: edis ? input.contactId : null,
    topic: edis ? null : input.topic,
    subject: edis ? input.subject.trim() || null : null,
  };
}

/**
 * Review preview asked for in the URL. Only dev builds honour it.
 *
 * @param search - `window.location.search`
 * @param dev - Whether this is a dev build
 * @returns `confirm`, `sent`, or null
 * @example
 * const _ = true;
 */
export function previewMode(search: string, dev: boolean): 'confirm' | 'sent' | null {
  if (!dev) {
    return null;
  }
  const value = new URLSearchParams(search).get('preview');
  return value === 'confirm' || value === 'sent' ? value : null;
}
