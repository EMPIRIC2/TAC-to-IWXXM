/**
 * Short names for the generated OpenAPI answer types (EV-052 / AC9 / D-S061-orval=1),
 * so the pages stay aligned with the committed OpenAPI snapshot.
 */
import type { components } from '../generated/openapi';

type Schemas = components['schemas'];

/**
 * Answer of POST /api/v1/decode-tac.
 * @example
 * const _ = true;
 */
export type DecodeTacResponse = Schemas['DecodeResponse'];

/**
 * Answer of GET /api/v1/lint-issue-catalog.
 * @example
 * const _ = true;
 */
export type LintIssueCatalogResponse = Schemas['LintIssueCatalogResponse'];
