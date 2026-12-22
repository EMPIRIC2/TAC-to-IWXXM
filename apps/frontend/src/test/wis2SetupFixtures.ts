/**
 * Saved WIS2 setup fixtures for the WIS2 setup page tests.
 * [Corpus: tests] [Corpus: api]
 */

import type { Wis2Setup } from '@/utils/wis2SetupApi';

/**
 * Build a saved setup with step 1 and step 3 done.
 *
 * @param overrides - Fields to change
 * @returns Setup
 * @example
 * const _ = true;
 */
export function makeWis2Setup(overrides: Partial<Wis2Setup> = {}): Wis2Setup {
  return {
    centre_name: 'Met Service',
    country: 'Trinidad and Tobago',
    centre_id: 'tt-met',
    contact_email: 'wis2@met.example',
    publish: {
      products: ['metar_speci', 'taf'],
      format: 'iwxxm_tac',
      stations: ['TTPP'],
    },
    catalogue: { title: '', data_policy: 'recommended', description: '' },
    topics: [
      'origin/a/wis2/tt-met/data/recommended/weather/aviation/metar',
      'origin/a/wis2/tt-met/data/recommended/weather/aviation/taf',
    ],
    topics_missing: [],
    steps: {
      centre: 'done',
      connection: 'not_connected',
      publish: 'done',
      catalogue: 'optional',
    },
    connected: false,
    credentials_collected: false,
    warnings: [],
    updated_at: '2026-12-18T18:02:00Z',
    ...overrides,
  };
}

/**
 * Build an empty, never saved setup.
 *
 * @returns Setup
 * @example
 * const _ = true;
 */
export function emptyWis2Setup(): Wis2Setup {
  return makeWis2Setup({
    centre_name: '',
    country: '',
    centre_id: '',
    contact_email: '',
    publish: { products: [], format: 'iwxxm', stations: 'all' },
    topics: [],
    steps: {
      centre: 'todo',
      connection: 'not_connected',
      publish: 'todo',
      catalogue: 'optional',
    },
    updated_at: null,
  });
}
