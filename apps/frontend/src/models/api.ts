/**
 * Frontend-owned API wire types (non-OpenAPI aliases).
 */

/**
 * Type `HealthResponse`.
 * @example
 * const _ = true;
 */
export interface HealthResponse {
  status: 'healthy' | 'degraded';
  version: string;
  tac2iwxxm_available: boolean;
}
/**
 * Type `ApiError`.
 * @example
 * const _ = true;
 */

/**
 * Type `ApiError`.
 * @example
 * const _ = true;
 */
export interface ApiError {
  message: string;
  errors: string[];
  total_errors?: number;
}

/**
 * Auth-gated mass file/folder ingest with server-side caps and sniff guards.
 *
 * **Endpoint**: POST /api/v1/ingest/mass
 *
 * Client expands folder picks to files before upload; zip archives may be sent
 * as-is for server unpack ([Corpus: product §F33], [Corpus: api]).
 *
 * @param params.files - Multipart files and/or ``.zip`` archives
 * @param params.accessToken - Required Bearer JWT
 * @param params.signal - Optional abort signal
 * @returns Per-file accept/reject list and summary counts
 * @example
 * const _ = true;
 */

/**
 * One code-name dictionary row from GET /code-name-dictionary.
 * @example
 * const _ = true;
 */
export interface CodeNameDictionaryItem {
  id: string;
  code: string;
  meaning: string;
  products: string[];
  countries: string[];
  wmo_amendment: string | null;
}

/**
 * Facets for Code names filters.
 * @example
 * const _ = true;
 */

/**
 * Facets for Code names filters.
 * @example
 * const _ = true;
 */
export interface CodeNameDictionaryFacets {
  products: string[];
  countries: string[];
  wmo_amendments: string[];
}

/**
 * Fetch the tagged Decoding code-name dictionary.
 *
 * **Endpoint**: GET /api/v1/code-name-dictionary
 * @example
 * const _ = true;
 */

/**
 * Selection-option kinds for Convert (four) + Send drawer (dissemination).
 * @example
 * const _ = true;
 */
export type SelectionOptionKind =
  | 'conversion'
  | 'tac_validation'
  | 'iwxxm_validation'
  | 'decoding'
  | 'dissemination';
