/** FileConverter workbench models. */

/**
 * Converter preferences blob read from storage / preference center.
 * @example
 * const _ = true;
 */
export interface StoredConverterPreferences {
  bulletinIdExample?: string;
  issuingCenter?: string;
  product?: string;
  profile?: unknown;
  exchangeProfile?: unknown;
  iwxxmVersion?: unknown;
  strictValidation?: boolean;
  strictLint?: boolean;
  strictConvert?: boolean;
  strictValidate?: boolean;
  includeNilReasons?: boolean;
  onError?: string;
  logLevel?: string;
  [key: string]: unknown;
}
