/**
 * Code-name dictionary client.
 */
import { apiUrl } from './apiBase';
import type { CodeNameDictionaryFacets, CodeNameDictionaryItem } from '@/models/api';

/**
 * Fetch the code-name dictionary.
 *
 * **Endpoint**: GET /api/v1/code-name-dictionary
 * @example
 * const _ = true;
 */
export async function fetchCodeNameDictionary(
  params: { signal?: AbortSignal } = {},
): Promise<{
  items: CodeNameDictionaryItem[];
  facets: CodeNameDictionaryFacets;
}> {
  const response = await fetch(apiUrl('/code-name-dictionary'), {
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
