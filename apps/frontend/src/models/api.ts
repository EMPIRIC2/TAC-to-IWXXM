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
