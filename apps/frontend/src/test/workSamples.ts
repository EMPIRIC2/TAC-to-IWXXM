/**
 * Sample reports and History sessions for the phase 2 page tests.
 * [Corpus: tests TC-UIR-210]
 */
import type { WorkSession } from '@metar/shared';

import type { WorkReport } from '@/models/workReport';
import { VALIDATION_NOT_RUN } from '@/models/workReport';

/**
 * A converted report for tests.
 * @example
 * // sampleReport('r1', { outcome: 'failed' });
 */
export function sampleReport(id: string, extra: Partial<WorkReport> = {}): WorkReport {
  return {
    id,
    sessionId: null,
    tac: 'METAR TTPP 111800Z=',
    product: 'METAR',
    source: 'paste',
    outputName: 'METARTTP',
    outcome: 'converted',
    xml: '<iwxxm:METAR/>',
    notes: [],
    groups: [],
    stop: null,
    failure: null,
    validation: VALIDATION_NOT_RUN,
    semanticProfile: 'icao_2025',
    createdAt: '2026-12-18T12:00:00.000Z',
    ...extra,
  };
}

/**
 * A stored session for tests.
 * @example
 * // sampleSession({ status: 'draft' });
 */
export function sampleSession(extra: Partial<WorkSession> = {}): WorkSession {
  return {
    id: 's1',
    user_id: 'local',
    product: 'metar',
    status: 'failed',
    title: 'METAR TTPP',
    manual_tac: 'METAR TTPP 1118Z=',
    pending_files: [],
    converted_results: [],
    errors: [],
    issues: [
      { code: 'MISSING_OBS_TIME', message: 'missing time', level: 'error', stop: true },
    ],
    conversion_params: {},
    kv_upload_key: null,
    deleted_at: null,
    created_at: '2026-12-11T20:38:00.000Z',
    updated_at: '2026-12-11T20:38:00.000Z',
    ...extra,
  };
}
