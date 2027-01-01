/**
 * Convert export metadata sidecar helpers (Phase A / F7.w).
 *
 * Builds optional `*.meta.json` siblings for IWXXM downloads. Never embeds
 * credentials, destination URIs, or auth tokens.
 */

export const CONVERSION_METADATA_TOGGLE_LABEL = 'Include conversion metadata';
export const CONVERSION_METADATA_TOGGLE_HELP =
  'When enabled, XML downloads include a small metadata file with library choices, convert settings, and optional lint counts. Nothing secret is stored.';
export const CONVERSION_METADATA_CHECKLIST_HEADING = 'Choose what to include';
export const CONVERSION_METADATA_CHECKLIST_LIBRARIES = 'Library selections';
export const CONVERSION_METADATA_CHECKLIST_YAML_HASHES =
  'Library YAML snapshots (hashes)';
export const CONVERSION_METADATA_CHECKLIST_CONVERT_CONTEXT =
  'Product, IWXXM version, and conversion time';
export const CONVERSION_METADATA_CHECKLIST_OPERATOR = 'Operator identity';
export const CONVERSION_METADATA_CHECKLIST_LINT = 'Lint and validation summary';
export const CONVERSION_METADATA_CHECKLIST_TAC_FINGERPRINT = 'TAC fingerprint';
export const CONVERSION_METADATA_CHECKLIST_MAPPING_BRIDGE = 'Mapping bridge summary';

export const CONVERSION_METADATA_PLACEHOLDER_YAML =
  'Library YAML hash snapshots will be included in a later release.';
export const CONVERSION_METADATA_PLACEHOLDER_LINT =
  'Per-result lint and validation summaries will be included in a later release.';
export const CONVERSION_METADATA_LINT_BATCH_NOTE =
  'Lint counts reflect the whole convert batch, not this file alone.';
export const CONVERSION_METADATA_PLACEHOLDER_MAPPING =
  'Mapping bridge match summaries will be included in a later release.';

/**
 * Type `ConversionMetadataLibraryIds`.
 * @example
 * const _ = true;
 */
export interface ConversionMetadataLibraryIds {
  conversionLibraryId: string;
  tacValidationLibraryId: string;
  iwxxmValidationLibraryId: string;
  disseminationLibraryId: string;
  decodingLibraryId: string;
}

/**
 * Snapshot of convert context captured when a result is created.
 * @example
 * const _ = true;
 */
export type ConversionExportContext = ConversionMetadataLibraryIds & {
  product: string;
  iwxxmVersion: string;
  reportVariant?: string;
};
