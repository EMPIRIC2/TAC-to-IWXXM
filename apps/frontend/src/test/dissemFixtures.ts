/**
 * Test data and API mocks for the Dissemination page tests. The test files
 * call `vi.mock('@/utils/disseminationApi')`, then `setupDissemMocks()`.
 * [Corpus: tests]
 */

import type { WorkSession } from '@metar/shared';
import { vi } from 'vitest';

import * as api from '@/utils/disseminationApi';
import type {
  Contact,
  DissemStatus,
  Draft,
  DraftSummary,
  HeadingResult,
  StationDefault,
} from '@/utils/disseminationApi';

/** Full WIS2 topics as WIS2 setup builds them. */
export const TOPICS = [
  'origin/a/wis2/tt-cmo/data/recommended/weather/aviation/metar',
  'origin/a/wis2/tt-cmo/data/recommended/weather/aviation/taf',
];

/** METAR used in the tests. */
export const METAR = 'METAR TTPP 111800Z 09012KT 9999 FEW022 31/24 Q1013 NOSIG=';

/** TAF used in the tests. */
export const TAF = 'TAF TTPP 111700Z 1118/1218 09012KT 9999 SCT020=';

/** Sending status as the API gives it today. */
export const STATUS: DissemStatus = {
  sending_connected: false,
  channels: [
    { id: 'wis2', state: 'not_connected', note: 'Being set up.' },
    { id: 'edis', state: 'pending_registration', note: 'Pending.' },
  ],
  sent_log: [],
  official_route_note: 'AMHS is the official route for IWXXM.',
};

/** One saved station default. */
export const DEFAULTS: StationDefault[] = [
  {
    icao: 'TTPP',
    metar_ttaaii: 'SATD31',
    taf_ttaaii: 'FTTD31',
    cccc: 'TTPP',
    updated_at: '2026-12-18T10:00:00Z',
  },
];

/** Three contacts. */
export const CONTACTS: Contact[] = [
  {
    id: 'c1',
    name: 'RTH Washington',
    channel: 'edis',
    address: 'edis@example.org',
    products: ['METAR', 'TAF'],
    last_sent_at: null,
  },
  {
    id: 'c2',
    name: 'CMO WIS2 node',
    channel: 'wis2',
    address: 'https://node.example.org',
    products: ['METAR', 'TAF'],
    last_sent_at: '2026-12-17T09:00:00Z',
  },
  {
    id: 'c3',
    name: 'CMO operations',
    channel: 'email',
    address: 'ops@example.org',
    products: ['ALL'],
    last_sent_at: null,
  },
];

/** Heading builder answer for the METAR. */
export const HEADING: HeadingResult = {
  station: 'TTPP',
  t1t2: 'SA',
  a1a2: 'TD',
  ii: '31',
  cccc: 'TTPP',
  yygggg: '111800',
  bbb: null,
  iwxxm_t1t2: 'LA',
  auto: ['t1t2', 'a1a2', 'ii', 'cccc', 'yygggg'],
  missing: [],
  heading_tac: 'SATD31 TTPP 111800',
  heading_iwxxm: 'LATD31 TTPP 111800',
};

/** One draft in the list. */
export const DRAFT_SUMMARY: DraftSummary = {
  id: 'd1',
  title: 'SATD31 TTPP 111800',
  channel: 'edis',
  format: 'tac',
  report_count: 1,
  heading_tac: 'SATD31 TTPP 111800',
  summary: '1 METAR · EDIS',
  created_at: '2026-12-18T09:00:00Z',
  updated_at: '2026-12-18T09:30:00Z',
};

/** The same draft in full. */
export const DRAFT: Draft = {
  ...DRAFT_SUMMARY,
  reports: [{ product: 'METAR', tac: METAR }],
  heading: { ...HEADING, a1a2: 'XX' },
  overrides: ['a1a2'],
  contact_id: 'c1',
  topic: null,
  subject: 'EDIS Message Input',
};

/**
 * A work session with converted results.
 *
 * @param id - Session id
 * @param results - Converted results
 * @param extra - Other fields
 * @returns Session
 * @example
 * const _ = true;
 */
export function session(
  id: string,
  results: Record<string, unknown>[],
  extra: Partial<WorkSession> = {},
): WorkSession {
  return {
    id,
    user_id: 'u1',
    product: 'metar',
    status: 'finished',
    title: id,
    manual_tac: '',
    pending_files: [],
    converted_results: results,
    errors: [],
    issues: [],
    conversion_params: {},
    kv_upload_key: null,
    deleted_at: null,
    created_at: '2026-12-18T08:00:00Z',
    updated_at: '2026-12-18T08:00:00Z',
    ...extra,
  };
}

/** Sessions with one passed METAR and one failed TAF. */
export const SESSIONS: WorkSession[] = [
  session('s1', [{ tac_input: METAR, iwxxm_xml: '<x/>' }]),
  session('s2', [{ tac_input: TAF, ok: false }], { product: 'taf' }),
];

/**
 * Give every mocked API call a default answer.
 *
 * @example
 * const _ = true;
 */
export function setupDissemMocks(): void {
  vi.mocked(api.getDissemStatus).mockResolvedValue(STATUS);
  vi.mocked(api.listStationDefaults).mockResolvedValue(DEFAULTS);
  vi.mocked(api.listContacts).mockResolvedValue(CONTACTS);
  vi.mocked(api.listDrafts).mockResolvedValue([]);
  vi.mocked(api.buildHeading).mockResolvedValue(HEADING);
  vi.mocked(api.checkHeading).mockResolvedValue({ valid: true, errors: {} });
  vi.mocked(api.listWis2Topics).mockResolvedValue(TOPICS);
  vi.mocked(api.listDissemSessions).mockResolvedValue({
    items: SESSIONS,
    total: 2,
    page: 1,
    limit: 50,
  });
}
