/**
 * Shipped first-party national lines — mirror of the API catalog.
 *
 * The deployed API ships the ICAO baseline only; national lines
 * (US_FAA_NWS, CA_ECCC) are superseded [Corpus: product §F36]. Hydrate
 * boundaries (restored sessions, stored preferences, WMO defaults sync,
 * guest picker fallback) coerce profile and ``LIB.*`` ids onto this list
 * so Convert never sends an id the API rejects (#1803).
 */

import type { LibraryAssetKind } from './conversionProfilesApi';
import { defaultLibraryId } from './libraryIds';

/** National lines the API serves on ``/selection-options`` (ICAO only). */
export const SHIPPED_NATIONAL_LINES = ['ICAO_2025'] as const;

/** Fallback line when a stored id is not shipped. */
export const DEFAULT_SHIPPED_NATIONAL_LINE: (typeof SHIPPED_NATIONAL_LINES)[number] =
  'ICAO_2025';

/** Legacy ICAO wire aliases that hydrate to the baseline without a note. */
const ICAO_ALIASES = new Set(['annex3']);

const SHIPPED_SET = new Set<string>(SHIPPED_NATIONAL_LINES);

const FIELD_KIND: ReadonlyArray<readonly [ConvertLibraryField, LibraryAssetKind]> = [
  ['conversionLibraryId', 'conversion'],
  ['tacValidationLibraryId', 'tac_validation'],
  ['iwxxmValidationLibraryId', 'iwxxm_validation'],
  ['disseminationLibraryId', 'dissemination'],
  ['decodingLibraryId', 'decoding'],
] as const;

/**
 * Convert param keys that hold library ids.
 * @example
 * const _ = true;
 */
export type ConvertLibraryField =
  | 'conversionLibraryId'
  | 'tacValidationLibraryId'
  | 'iwxxmValidationLibraryId'
  | 'disseminationLibraryId'
  | 'decodingLibraryId';

/**
 * Normalize a national line / profile id for comparison (uppercase, hyphen → underscore).
 *
 * @param value - Raw line or profile id
 * @example
 * const _ = true;
 */
function normalizeLine(value: string): string {
  return value.trim().toUpperCase().replace(/-/g, '_');
}

/**
 * Whether the national line is shipped by the API.
 *
 * @param line - National line id such as ``ICAO_2025``
 * @example
 * const _ = true;
 */
export function isShippedNationalLine(line: string): boolean {
  return SHIPPED_SET.has(normalizeLine(line));
}

/**
 * Whether a stored semantic profile id maps onto a shipped line without a fallback note.
 *
 * Legacy ICAO aliases (``annex3``) count as shipped; ``US_FAA_NWS`` / ``CA_ECCC`` /
 * ``iwxxm_us`` do not.
 *
 * @param profile - Stored or restored profile id
 * @example
 * const _ = true;
 */
export function isShippedSemanticProfile(profile: unknown): boolean {
  if (typeof profile !== 'string' || !profile.trim()) {
    return true;
  }
  return (
    isShippedNationalLine(profile) || ICAO_ALIASES.has(profile.trim().toLowerCase())
  );
}

/**
 * National line from a first-party ``LIB.*`` id (``LIB.CONVERSION.US_FAA_NWS`` → ``US_FAA_NWS``).
 *
 * @param id - Library asset id
 * @returns National line, or ``undefined`` for custom (non ``LIB.*``) ids
 * @example
 * const _ = true;
 */
export function nationalLineFromLibraryId(id: string): string | undefined {
  const parts = id.trim().split('.');
  if (parts.length >= 3 && parts[0] === 'LIB') {
    return parts.slice(2).join('.');
  }
  return undefined;
}

/**
 * Result of {@link coerceShippedLibraryIds}.
 * @example
 * const _ = true;
 */
export interface ShippedLibraryIdsResult<T> {
  libraryIds: T;
  /** True when at least one first-party id was moved onto the shipped line. */
  coerced: boolean;
}

/**
 * Replace first-party ``LIB.*`` ids on an unshipped national line with the shipped
 * line's id of the same kind. Custom (non ``LIB.*``) ids are kept.
 *
 * @param ids - Partial or full set of Convert library ids
 * @returns Coerced ids plus whether any changed
 * @example
 * const _ = true;
 */
export function coerceShippedLibraryIds<
  T extends Partial<Record<ConvertLibraryField, string>>,
>(ids: T): ShippedLibraryIdsResult<T> {
  const next = { ...ids };
  let coerced = false;
  for (const [field, kind] of FIELD_KIND) {
    const raw = ids[field];
    if (typeof raw !== 'string' || !raw.trim()) {
      continue;
    }
    const line = nationalLineFromLibraryId(raw);
    if (line === undefined || isShippedNationalLine(line)) {
      continue;
    }
    next[field] = defaultLibraryId(
      kind,
      DEFAULT_SHIPPED_NATIONAL_LINE,
    ) as T[typeof field];
    coerced = true;
  }
  return { libraryIds: next, coerced };
}
