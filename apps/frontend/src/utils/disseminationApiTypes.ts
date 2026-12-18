/**
 * Types of the dissemination preparation API.
 * [Corpus: api] [Corpus: fr FR-090..FR-097]
 */

/**
 * Format of a bulletin.
 * @example
 * const _ = true;
 */
export type DissemFormat = 'tac' | 'iwxxm' | 'both';

/**
 * Channel of a bulletin.
 * @example
 * const _ = true;
 */
export type DissemChannel = 'wis2' | 'edis';

/**
 * Channel of an address book contact.
 * @example
 * const _ = true;
 */
export type ContactChannel = 'edis' | 'wis2' | 'email' | 'amhs';

/**
 * One part of the WMO abbreviated heading.
 * @example
 * const _ = true;
 */
export type HeadingField = 't1t2' | 'a1a2' | 'ii' | 'cccc' | 'yygggg' | 'bbb';

/**
 * Heading parts by field; `null` when empty.
 * @example
 * const _ = true;
 */
export type HeadingValues = Record<HeadingField, string | null>;

/**
 * Report product that can go in a bulletin.
 * @example
 * const _ = true;
 */
export type DissemProduct = 'METAR' | 'SPECI' | 'TAF';

/**
 * One report in a bulletin.
 * @example
 * const _ = true;
 */
export interface DissemReport {
  /** Product. */
  product: DissemProduct;
  /** Report text. */
  tac: string;
}

/**
 * One row of the sent log.
 * @example
 * const _ = true;
 */
export interface SentLogEntry {
  /** Time sent, ISO 8601. */
  sent_at: string;
  /** Bulletin heading. */
  heading: string;
  /** Channel name. */
  channel: string;
  /** Recipient name. */
  recipient: string;
  /** Delivery result. */
  result: string;
  /** Operator name. */
  sent_by: string;
}

/**
 * State of one channel.
 * @example
 * const _ = true;
 */
export interface DissemChannelState {
  /** Channel id. */
  id: string;
  /** Connection state. */
  state: string;
  /** Short note. */
  note?: string | null;
}

/**
 * Answer of `GET /dissemination/status`.
 * @example
 * const _ = true;
 */
export interface DissemStatus {
  /** Whether any send is connected. */
  sending_connected: boolean;
  /** Channel states. */
  channels: DissemChannelState[];
  /** Bulletins sent today. */
  sent_log: SentLogEntry[];
  /** Note that AMHS is the official IWXXM route. */
  official_route_note?: string | null;
}

/**
 * Bulletin defaults of one station.
 * @example
 * const _ = true;
 */
export interface StationDefault {
  /** Station ICAO. */
  icao: string;
  /** METAR T1T2A1A2ii. */
  metar_ttaaii: string | null;
  /** TAF T1T2A1A2ii. */
  taf_ttaaii: string | null;
  /** Originator. */
  cccc: string | null;
  /** Last change, ISO 8601. */
  updated_at: string | null;
}

/**
 * Editable part of a station default.
 * @example
 * const _ = true;
 */
export type StationDefaultInput = Pick<
  StationDefault,
  'metar_ttaaii' | 'taf_ttaaii' | 'cccc'
>;

/**
 * One address book contact.
 * @example
 * const _ = true;
 */
export interface Contact {
  /** Contact id. */
  id: string;
  /** Name. */
  name: string;
  /** Channel. */
  channel: ContactChannel;
  /** Address or link. */
  address: string;
  /** Products, or `['ALL']`. */
  products: string[];
  /** Last send, ISO 8601. */
  last_sent_at: string | null;
}

/**
 * Editable part of a contact.
 * @example
 * const _ = true;
 */
export type ContactInput = Pick<Contact, 'name' | 'channel' | 'address' | 'products'>;

/**
 * Answer of the heading builder.
 * @example
 * const _ = true;
 */
export interface HeadingResult extends HeadingValues {
  /** Station used. */
  station: string | null;
  /** IWXXM data type. */
  iwxxm_t1t2: string | null;
  /** Fields filled automatically. */
  auto: string[];
  /** Fields without a value. */
  missing: string[];
  /** Full TAC heading, or null. */
  heading_tac: string | null;
  /** Full IWXXM heading, or null. */
  heading_iwxxm: string | null;
}

/**
 * Answer of the heading check.
 * @example
 * const _ = true;
 */
export interface HeadingCheckResult {
  /** Whether every field is valid. */
  valid: boolean;
  /** Error text by field. */
  errors: Partial<Record<HeadingField, string>>;
}

/**
 * Body of a draft.
 * @example
 * const _ = true;
 */
export interface DraftPayload {
  /** Title. */
  title: string;
  /** Reports. */
  reports: DissemReport[];
  /** Format. */
  format: DissemFormat;
  /** Heading parts. */
  heading: HeadingValues;
  /** Fields the operator changed. */
  overrides: HeadingField[];
  /** Channel. */
  channel: DissemChannel;
  /** Address book contact. */
  contact_id: string | null;
  /** WIS2 topic. */
  topic: string | null;
  /** EDIS subject. */
  subject: string | null;
}

/**
 * A draft as the drafts list shows it.
 * @example
 * const _ = true;
 */
export interface DraftSummary {
  /** Draft id. */
  id: string;
  /** Title. */
  title: string;
  /** Channel. */
  channel: DissemChannel;
  /** Format. */
  format: DissemFormat;
  /** Number of reports. */
  report_count: number;
  /** TAC heading line, or null when incomplete. */
  heading_tac: string | null;
  /** Short summary. */
  summary: string;
  /** Created, ISO 8601. */
  created_at: string | null;
  /** Last change, ISO 8601. */
  updated_at: string | null;
}

/**
 * A full saved draft.
 * @example
 * const _ = true;
 */
export type Draft = DraftSummary & DraftPayload;
