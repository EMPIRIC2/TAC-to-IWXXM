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
export interface CodeNameDictionaryFacets {
  products: string[];
  countries: string[];
  wmo_amendments: string[];
}
