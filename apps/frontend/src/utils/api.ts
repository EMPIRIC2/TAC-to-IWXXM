/**
 * Backend API Client
 *
 * Handles all communication with the METAR to IWXXM backend API.
 * All endpoints use the versioned base path: /api/v1/
 */

import { apiUrl, getApiBaseUrl } from './apiBase';
import { apiErrorMessage, withTimeout } from './apiErrors';
import type { DecodeTacResponse, LintIssueCatalogResponse } from '@/models/openapi';
import type { HealthResponse } from '@/models/api';

export type { DecodeTacResponse, LintIssueCatalogResponse } from '@/models/openapi';

export type {
  CodeNameDictionaryFacets,
  CodeNameDictionaryItem,
  HealthResponse,
} from '@/models/api';

export { fetchCodeNameDictionary } from './apiCatalog';

/**
 * Check backend health status
 *
 * **Endpoint**: GET /health
 * @example
 * const _ = true;
 */
export async function checkHealth(): Promise<HealthResponse> {
  try {
    const response = await fetch(`${getApiBaseUrl()}/health`, {
      method: 'GET',
    });

    if (!response.ok) {
      throw new Error(`Health check failed: ${response.statusText}`);
    }

    return (await response.json()) as HealthResponse;
  } catch (error) {
    console.error('Health check error:', error);
    throw error;
  }
}

/**
 * Fetch the tac-validate issue registry catalog (F15 / E11-31).
 *
 * **Endpoint**: GET /api/v1/lint-issue-catalog
 * @example
 * const _ = true;
 */
export async function fetchLintIssueCatalog(params?: {
  signal?: AbortSignal;
}): Promise<LintIssueCatalogResponse> {
  const response = await withTimeout(
    fetch(apiUrl('/lint-issue-catalog'), {
      method: 'GET',
      signal: params?.signal,
    }),
    15000,
  );

  if (!response.ok) {
    const error: unknown = await response.json().catch(() => ({
      message: `Catalog fetch failed: ${response.statusText}`,
    }));
    throw new Error(apiErrorMessage(error, `HTTP ${response.status}`));
  }

  return (await response.json()) as LintIssueCatalogResponse;
}

/**
 * Decode TAC into ordered Code | Explanation segments.
 *
 * **Endpoint**: POST /api/v1/decode-tac
 *
 * @param params.manualText - TAC text
 * @param params.product - Required F6 product id
 * @returns Ordered segments and residuals
 * @example
 * const _ = true;
 */
export async function decodeTac(params: {
  manualText: string;
  product: string;
  accessToken?: string;
  signal?: AbortSignal;
}): Promise<DecodeTacResponse> {
  const response = await withTimeout(
    fetch(apiUrl('/decode-tac'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tac: params.manualText, product: params.product }),
      signal: params.signal,
    }),
    15000,
  );

  if (!response.ok) {
    const error: unknown = await response.json().catch(() => ({
      message: `Decode failed: ${response.statusText}`,
    }));
    throw new Error(apiErrorMessage(error, `HTTP ${response.status}`));
  }

  return (await response.json()) as DecodeTacResponse;
}

/**
 * Download file from blob
 *
 * @param blob - File blob to download
 * @param filename - Filename for the download
 * @example
 * const _ = true;
 */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default {
  checkHealth,
  decodeTac,
  fetchLintIssueCatalog,
  downloadBlob,
};
