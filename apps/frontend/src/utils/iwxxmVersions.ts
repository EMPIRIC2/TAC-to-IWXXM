/**
 * IWXXM supported versions from Python SoT export (#851 / D-S046-sot).
 *
 * Regenerate: `make export-iwxxm-versions`
 * Artifact: `apps/frontend/src/generated/iwxxm_versions.json`
 */

import iwxxmVersionsJson from '@/generated/iwxxm_versions.json';

/**
 * Type `IwxxmVersionRole`.
 * @example
 * const _ = true;
 */
export type IwxxmVersionRole = 'latest' | 'previous';

/**
 * Type `IwxxmVersionEntry`.
 * @example
 * const _ = true;
 */
export interface IwxxmVersionEntry {
  id: string;
  role: IwxxmVersionRole;
}

/**
 * Type `IwxxmVersionsSoT`.
 * @example
 * const _ = true;
 */
export interface IwxxmVersionsSoT {
  default: string;
  versions: IwxxmVersionEntry[];
}

/** Committed SoT payload (roles drive Latest / Previous labels). */
export const IWXXM_VERSIONS_SOT = iwxxmVersionsJson as IwxxmVersionsSoT;

/** Version ids as a union-friendly string list (runtime). */
export const IWXXM_VERSION_IDS = IWXXM_VERSIONS_SOT.versions.map((v) => v.id);

/**
 * Type `IwxxmVersionId`.
 * @example
 * const _ = true;
 */
export type IwxxmVersionId = (typeof IWXXM_VERSION_IDS)[number];

/** Default IWXXM line (matches Python ``DEFAULT_VERSION``). */
export const DEFAULT_IWXXM_VERSION = IWXXM_VERSIONS_SOT.default as IwxxmVersionId;

/**
 * Human label for a role — UJ-050 / #854.
 *
 * @param role - ``latest`` or ``previous`` from SoT
 * @returns Display role word
 * @example
 * const _ = true;
 */
export function roleLabel(role: IwxxmVersionRole): string {
  return role === 'latest' ? 'Latest' : 'Previous';
}

/**
 * Option label ``{id} ({Latest|Previous})``.
 *
 * @param entry - SoT version row
 * @returns Select option text
 * @example
 * const _ = true;
 */
export function versionOptionLabel(entry: IwxxmVersionEntry): string {
  return `${entry.id} (${roleLabel(entry.role)})`;
}

/** Ordered select options from SoT. */
export const IWXXM_VERSION_OPTIONS = IWXXM_VERSIONS_SOT.versions.map((entry) => ({
  value: entry.id as IwxxmVersionId,
  label: versionOptionLabel(entry),
  role: entry.role,
}));

/**
 * Narrow unknown prefs / form values to a supported SoT id.
 *
 * @param value - Candidate version string
 * @returns Supported id or SoT default
 * @example
 * const _ = true;
 */
export function coerceIwxxmVersion(value: unknown): IwxxmVersionId {
  if (typeof value === 'string' && IWXXM_VERSION_IDS.includes(value)) {
    return value as IwxxmVersionId;
  }
  return DEFAULT_IWXXM_VERSION;
}

/**
 * Version an IWXXM document is written in, from its namespace.
 *
 * @param xml - IWXXM document
 * @returns Supported id, or the default for another version or no namespace
 * @example
 * const _ = true;
 */
export function iwxxmVersionOfXml(xml: string): IwxxmVersionId {
  return coerceIwxxmVersion(/icao\.int\/iwxxm\/([^"'/]+)/.exec(xml)?.[1]);
}
