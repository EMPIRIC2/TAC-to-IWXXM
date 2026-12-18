/**
 * Calls of the WIS2 setup page: read and change the signed-in operator's
 * WIS2 setup. The setup holds the centre details, what to publish and the
 * catalogue description. It holds no WIS2 sign-in details.
 * [Corpus: api] [Corpus: fr FR-097] [Corpus: dissemination-posture]
 */

import { betaJson } from './betaApi';

/**
 * Report kinds the setup can publish.
 * @example
 * const _ = true;
 */
export type Wis2Product = 'metar_speci' | 'taf' | 'sigmet';

/**
 * Form of the published reports.
 * @example
 * const _ = true;
 */
export type Wis2Format = 'iwxxm_tac' | 'iwxxm' | 'tac';

/**
 * WIS2 data policy of the catalogue record.
 * @example
 * const _ = true;
 */
export type Wis2DataPolicy = 'recommended' | 'core';

/**
 * What to publish.
 * @example
 * const _ = true;
 */
export interface Wis2Publish {
  /** Report kinds. */
  products: Wis2Product[];
  /** Report form. */
  format: Wis2Format;
  /** All the operator's stations, or a list of ICAO codes. */
  stations: 'all' | string[];
}

/**
 * Catalogue description.
 * @example
 * const _ = true;
 */
export interface Wis2Catalogue {
  /** Title. */
  title: string;
  /** Data policy. */
  data_policy: Wis2DataPolicy;
  /** Description. */
  description: string;
}

/**
 * Fields the operator can change (the PATCH body).
 * @example
 * const _ = true;
 */
export interface Wis2SetupEdit {
  /** Name of the meteorological service. */
  centre_name: string;
  /** Country. */
  country: string;
  /** WIS2 centre-id. */
  centre_id: string;
  /** Contact email. */
  contact_email: string;
  /** What to publish. */
  publish: Wis2Publish;
  /** Catalogue description. */
  catalogue: Wis2Catalogue;
}

/**
 * Product that has no WIS2 aviation topic.
 * @example
 * const _ = true;
 */
export interface Wis2TopicMissing {
  /** Product value. */
  product: string;
  /** Note from the service. */
  note: string;
}

/**
 * State of each step, as the service works it out from the saved setup.
 * @example
 * const _ = true;
 */
export interface Wis2Steps {
  /** Step 1. */
  centre: 'done' | 'todo';
  /** Step 2: there is no connection yet. */
  connection: 'not_connected';
  /** Step 3. */
  publish: 'done' | 'todo';
  /** Optional step. */
  catalogue: 'done' | 'optional';
}

/**
 * Saved WIS2 setup with what the service works out from it.
 * @example
 * const _ = true;
 */
export interface Wis2Setup extends Wis2SetupEdit {
  /** Topics built from the centre-id (recommended, not core). */
  topics: string[];
  /** Chosen products with no topic. */
  topics_missing: Wis2TopicMissing[];
  /** Step states. */
  steps: Wis2Steps;
  /** Always false until a transport exists. */
  connected: false;
  /** Always false: no WIS2 sign-in details are collected. */
  credentials_collected: false;
  /** Warnings, such as a core data policy. */
  warnings: string[];
  /** Time of the last save, or null. */
  updated_at: string | null;
}

/**
 * API path of the setup.
 * @example
 * const _ = true;
 */
export const WIS2_SETUP_PATH = '/wis2-setup';

/**
 * Read the operator's WIS2 setup.
 *
 * @param token - Bearer token
 * @param signal - Abort signal
 * @returns The setup
 * @example
 * const _ = true;
 */
export function fetchWis2Setup(
  token: string,
  signal?: AbortSignal,
): Promise<Wis2Setup> {
  return betaJson<Wis2Setup>(WIS2_SETUP_PATH, { token, signal });
}

/**
 * Save the operator's WIS2 setup.
 *
 * @param token - Bearer token
 * @param edit - Changed fields
 * @returns The saved setup
 * @example
 * const _ = true;
 */
export function saveWis2Setup(token: string, edit: Wis2SetupEdit): Promise<Wis2Setup> {
  return betaJson<Wis2Setup>(WIS2_SETUP_PATH, { method: 'PATCH', token, body: edit });
}
