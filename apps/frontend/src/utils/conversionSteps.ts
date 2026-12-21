/**
 * Conversion steps: the rule set (library) Convert uses for decoding, TAC
 * checks, IWXXM mapping and IWXXM checks. Kept from the old Preferences page;
 * a change applies at once, as before.
 * [Corpus: fr FR-099] [Corpus: domain §Profiles]
 */

import type { LibraryPickerValues } from '@/app/components/LibraryPickersBar';
import { libraryIdsForNationalLine } from './libraryIds';
import { coerceIwxxmProfile } from './semanticProfile';
import {
  defaultWmoLibraryDefaultsSync,
  readWmoLibraryDefaultsSync,
  resetWmoLibraryDefaultsSync,
  writeWmoLibraryDefaultsSync,
  type WmoLibraryDefaultsSync,
} from './wmoLibraryDefaultsSync';

/** Convert preferences key that also carries the library ids. */
const CONVERTER_KEY = 'metar_converter_preferences';

/**
 * The stored steps, or the WMO defaults.
 *
 * @returns Profile and library ids
 * @example
 * const _ = true;
 */
export function readConversionSteps(): WmoLibraryDefaultsSync {
  return readWmoLibraryDefaultsSync() ?? defaultWmoLibraryDefaultsSync();
}

/**
 * Store steps where Convert reads them (WMO sync and Convert preferences).
 *
 * @param sync - Profile and library ids
 * @example
 * const _ = true;
 */
export function persistConversionSteps(sync: WmoLibraryDefaultsSync): void {
  writeWmoLibraryDefaultsSync(sync);
  try {
    let prior: Record<string, unknown> = {};
    try {
      prior = JSON.parse(localStorage.getItem(CONVERTER_KEY) || '{}') as Record<
        string,
        unknown
      >;
    } catch {
      prior = {};
    }
    localStorage.setItem(
      CONVERTER_KEY,
      JSON.stringify({ ...prior, profile: sync.profile, ...sync.libraryIds }),
    );
  } catch {
    // Storage blocked: the WMO sync write was already attempted.
  }
}

/**
 * Steps after a picker change: a new conversion engine profile moves the
 * profile, and dissemination follows the national line when it is empty.
 *
 * @param next - Picked library ids
 * @param currentProfile - Profile before the change
 * @param engineProfileId - Profile of a newly picked conversion library
 * @returns Steps to store
 * @example
 * const _ = true;
 */
export function stepsAfterChange(
  next: LibraryPickerValues,
  currentProfile: string,
  engineProfileId?: string,
): WmoLibraryDefaultsSync {
  const profile = coerceIwxxmProfile(engineProfileId ?? currentProfile);
  return {
    profile,
    libraryIds: {
      ...next,
      disseminationLibraryId:
        next.disseminationLibraryId ||
        libraryIdsForNationalLine(profile).disseminationLibraryId,
    },
  };
}

/**
 * Put the WMO defaults back and store them.
 *
 * @returns The defaults
 * @example
 * const _ = true;
 */
export function resetConversionSteps(): WmoLibraryDefaultsSync {
  const sync = resetWmoLibraryDefaultsSync();
  persistConversionSteps(sync);
  return sync;
}
