import type {
  WorkSessionConversionLog,
  WorkSessionConversionParams,
} from '@/models/workSession';
/**
 * Build F5/F7 work-session API payloads from converter UI state.
 */

import type {
  WorkSessionProduct,
  WorkSessionStatus,
  WorkSessionUpsertPayload,
} from '@metar/shared';
import type { ConversionExportContext } from './conversionExportMetadata';
import { resolveConvertProduct, type TacProductSelection } from './tacProduct';

/**
 * Type `ConvertedFileSnapshot`.
 * @example
 * const _ = true;
 */
export interface ConvertedFileSnapshot {
  originalName: string;
  originalContent: string;
  convertedContent: string;
  /** 1-based index when manual input had multiple lines (#655 / EV-007). */
  manualLineIndex?: number;
  /** Total manual lines in the batch. */
  manualLineTotal?: number;
  /** Epoch ms when conversion produced this result (metadata convertedAt). */
  convertedAt?: number;
  /** Convert-time library/product snapshot for metadata sidecars. */
  exportContext?: ConversionExportContext;
}

/**
 * Type `ConverterSnapshot`.
 * @example
 * const _ = true;
 */
export interface ConverterSnapshot {
  manualInput: string;
  pendingFiles: { name: string; content: string }[];
  convertedFiles: ConvertedFileSnapshot[];
  conversionLog: WorkSessionConversionLog | null;
  conversionParams: WorkSessionConversionParams;
}

const ICAO_RE = /\b(?:METAR|SPECI|TAF)\s+(?:COR\s+)?([A-Z]{4})\b/;

const SESSION_PRODUCTS = new Set<WorkSessionProduct>([
  'airmet',
  'metar',
  'sigmet',
  'speci',
  'taf',
  'vaa',
  'tca',
  'swxa',
  'vona',
]);

/**
 * Resolve top-level session ``product`` from converter params + TAC (lowercase).
 * @example
 * const _ = true;
 */
/**
 * resolveSessionProduct.
 * @example
 * const _ = true;
 */
export function resolveSessionProduct(snapshot: ConverterSnapshot): WorkSessionProduct {
  const raw = snapshot.conversionParams.product;
  const selection =
    typeof raw === 'string' && raw.trim()
      ? (raw.trim() as TacProductSelection)
      : 'auto';
  const resolved = resolveConvertProduct(selection, snapshot.manualInput);
  const lower = resolved.toLowerCase() as WorkSessionProduct;
  return SESSION_PRODUCTS.has(lower) ? lower : 'metar';
}

/**
 * Derive a human-readable session title from TAC manual input.
 *
 * @param manualInput - Raw TAC text; ICAO is extracted when present.
 * @returns Title such as `KJFK · 2026-08-31 12:34`.
 * @example
 * const _ = true;
 */
/**
 * extractSessionTitle.
 * @example
 * const _ = true;
 */
export function extractSessionTitle(manualInput: string): string {
  const match = manualInput.match(ICAO_RE);
  const icao = match?.[1] ?? 'TAC';
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  return `${icao} · ${stamp}`;
}

/**
 * Build a work-session upsert payload from converter UI state.
 *
 * @param snapshot - Current converter fields and conversion results.
 * @param options - Optional status override and KV upload key.
 * @returns Payload ready for local or remote session APIs.
 * @example
 * const _ = true;
 */
/**
 * buildWorkSessionPayload.
 * @example
 * const _ = true;
 */
export function buildWorkSessionPayload(
  snapshot: ConverterSnapshot,
  options?: { status?: WorkSessionStatus; kvUploadKey?: string },
): WorkSessionUpsertPayload {
  const payload: WorkSessionUpsertPayload = {
    title: extractSessionTitle(snapshot.manualInput),
    product: resolveSessionProduct(snapshot),
    manual_tac: snapshot.manualInput,
    pending_files: snapshot.pendingFiles.map((file) => ({
      name: file.name,
      content: file.content,
    })),
    converted_results: snapshot.convertedFiles.map((file) => ({
      name: file.originalName,
      tac_input: file.originalContent,
      iwxxm_xml: file.convertedContent,
      ...(file.manualLineIndex != null && file.manualLineTotal != null
        ? {
            manual_line_index: file.manualLineIndex,
            manual_line_total: file.manualLineTotal,
          }
        : {}),
      ...(typeof file.convertedAt === 'number'
        ? { converted_at: file.convertedAt }
        : {}),
      ...(file.exportContext ? { export_context: file.exportContext } : {}),
    })),
    errors: snapshot.conversionLog?.errors ?? [],
    issues: snapshot.conversionLog?.issues ?? [],
    conversion_params: snapshot.conversionParams,
  };
  if (options?.status) {
    payload.status = options.status;
  }
  if (options?.kvUploadKey) {
    payload.kv_upload_key = options.kvUploadKey;
  }
  return payload;
}
