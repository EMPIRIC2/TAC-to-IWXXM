/* eslint-disable complexity */
/**
 * Rule catalog, code-name dictionary, and selection-option clients.
 */
import { apiUrl } from './apiBase';
import type {
  CodeNameDictionaryFacets,
  CodeNameDictionaryItem,
  SelectionOptionKind,
} from '@/models/api';
/**
 * Fetch a package-owned trust catalog by family.
 *
 * **Endpoint**: GET /api/v1/rule-catalogs
 * @example
 * const _ = true;
 */

/**
 * Fetch a package-owned trust catalog by family.
 *
 * **Endpoint**: GET /api/v1/rule-catalogs
 * @example
 * const _ = true;
 */
/**
 * fetchRuleCatalog.
 * @example
 * const _ = true;
 */
export async function fetchRuleCatalog(params: {
  family: 'tac' | 'iwxxm' | 'conversion' | 'dissemination' | 'decoding';
  product?: string;
  signal?: AbortSignal;
}): Promise<{
  family: string;
  items: Array<{
    id: string;
    title: string;
    summary: string;
    severity?: string | null;
    tags?: string[];
    issue_type?: string | null;
    source_url?: string | null;
    source_attribution?: string | null;
    source_access?: string | null;
    source_locator?: string | null;
    conform_note?: string | null;
  }>;
}> {
  const query = new URLSearchParams();
  query.set('family', params.family);
  if (params.product?.trim()) {
    query.set('product', params.product.trim().toLowerCase());
  }
  const response = await fetch(apiUrl(`/rule-catalogs?${query.toString()}`), {
    method: 'GET',
    signal: params.signal,
  });
  if (!response.ok) {
    throw new Error(`rule-catalogs failed: ${response.status}`);
  }
  return response.json() as Promise<{
    family: string;
    items: Array<{
      id: string;
      title: string;
      summary: string;
      severity?: string | null;
      tags?: string[];
      issue_type?: string | null;
      source_url?: string | null;
      source_attribution?: string | null;
      source_access?: string | null;
      source_locator?: string | null;
      conform_note?: string | null;
    }>;
  }>;
}

/**
 * One code-name dictionary row from GET /code-name-dictionary.
 * @example
 * const _ = true;
 */

/**
 * Fetch the tagged Decoding code-name dictionary.
 *
 * **Endpoint**: GET /api/v1/code-name-dictionary
 * @example
 * const _ = true;
 */
/**
 * fetchCodeNameDictionary.
 * @example
 * const _ = true;
 */
export async function fetchCodeNameDictionary(
  params: {
    q?: string;
    product?: string;
    country?: string;
    wmo_amendment?: string;
    signal?: AbortSignal;
  } = {},
): Promise<{
  items: CodeNameDictionaryItem[];
  facets: CodeNameDictionaryFacets;
}> {
  const query = new URLSearchParams();
  if (params.q?.trim()) {
    query.set('q', params.q.trim());
  }
  if (params.product?.trim()) {
    query.set('product', params.product.trim());
  }
  if (params.country?.trim()) {
    query.set('country', params.country.trim());
  }
  if (params.wmo_amendment?.trim()) {
    query.set('wmo_amendment', params.wmo_amendment.trim());
  }
  const suffix = query.toString() ? `?${query.toString()}` : '';
  const response = await fetch(apiUrl(`/code-name-dictionary${suffix}`), {
    method: 'GET',
    signal: params.signal,
  });
  if (!response.ok) {
    throw new Error(`code-name-dictionary failed: ${response.status}`);
  }
  return response.json() as Promise<{
    items: CodeNameDictionaryItem[];
    facets: CodeNameDictionaryFacets;
  }>;
}

/**
 * Selection-option kinds for Convert (four) + Send drawer (dissemination).
 * @example
 * const _ = true;
 */

/**
 * Fetch deployed selection options for dropdowns (TP-YCL-01).
 *
 * **Endpoint**: GET /api/v1/selection-options
 * @example
 * const _ = true;
 */
/**
 * fetchSelectionOptions.
 * @example
 * const _ = true;
 */
export async function fetchSelectionOptions(params: {
  kind: SelectionOptionKind;
  signal?: AbortSignal;
}): Promise<{ kind: string; options: Array<{ id: string; label: string }> }> {
  const query = new URLSearchParams({ kind: params.kind });
  const response = await fetch(apiUrl(`/selection-options?${query.toString()}`), {
    method: 'GET',
    signal: params.signal,
  });
  if (!response.ok) {
    throw new Error(`selection-options failed: ${response.status}`);
  }
  return response.json() as Promise<{
    kind: string;
    options: Array<{ id: string; label: string }>;
  }>;
}
