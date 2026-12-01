/**
 * WMO-friendly download bundle helpers (TAC + IWXXM XML).
 *
 * [Corpus: domain] [Corpus: api §convert include_conversion_metadata ZIP]
 */

/** Suggested archive stem when building a WMO-style bundle. */
export const WMO_BUNDLE_STEM = 'wmo-iwxxm-bundle';

/**
 * One file entry inside a download zip.
 * @example
 * const _ = true;
 */
export interface WmoBundleEntry {
  name: string;
  content: string;
}

/**
 * Build TAC + XML (+ optional meta) entries for a paired save.
 *
 * @param input.xmlName - IWXXM filename
 * @param input.xmlContent - IWXXM XML
 * @param input.tacName - TAC source filename
 * @param input.tacContent - Original TAC
 * @param input.metaName - Optional metadata sidecar name
 * @param input.metaContent - Optional metadata JSON
 * @returns Zip entries in stable order: XML, TAC, meta
 * @example
 * const _ = true;
 */
export function buildTacXmlBundleEntries(input: {
  xmlName: string;
  xmlContent: string;
  tacName: string;
  tacContent: string;
  metaName?: string;
  metaContent?: string;
}): WmoBundleEntry[] {
  const entries: WmoBundleEntry[] = [
    { name: input.xmlName, content: input.xmlContent },
    { name: input.tacName, content: input.tacContent },
  ];
  if (input.metaName && input.metaContent != null) {
    entries.push({ name: input.metaName, content: input.metaContent });
  }
  return entries;
}

/**
 * Map TAC AHL T1T2 to IWXXM bulletin T1T2 when known.
 *
 * @param tacTt - TAC abbreviated heading T1T2 (e.g. SA, FC, WS)
 * @returns IWXXM T1T2 (LA, LP, LS, …) or null
 * @example
 * const _ = true;
 */
export function tacTtToIwxxmTt(tacTt: string): string | null {
  const tt = tacTt.trim().toUpperCase();
  const map: Record<string, string> = {
    SA: 'LA',
    SP: 'LP',
    FC: 'LT',
    FT: 'LT',
    WS: 'LS',
    WV: 'LV',
    WC: 'LY',
    WA: 'LW',
    FK: 'LK',
    FV: 'LU',
  };
  return map[tt] ?? null;
}

/**
 * Ensure a download name ends with `.xml`.
 *
 * @param fallbackXmlName - Operator or default stem/name
 * @returns Filename ending in `.xml`
 * @example
 * const _ = true;
 */
function ensureXmlName(fallbackXmlName: string): string {
  if (fallbackXmlName.endsWith('.xml')) {
    return fallbackXmlName;
  }
  return `${fallbackXmlName || 'download'}.xml`;
}

/**
 * True when AHL parts are complete enough for a WMO IWXXM filename.
 *
 * @param parts - Normalized AHL pieces
 * @returns Whether `wmoIwxxmFileName` can emit the A_… form
 * @example
 * const _ = true;
 */
function ahlPartsReady(parts: {
  iwxxmTt: string | null;
  aa: string;
  ii: string;
  cccc: string;
  yygggg: string;
}): boolean {
  return Boolean(
    parts.iwxxmTt &&
    parts.aa.length === 2 &&
    parts.ii &&
    parts.cccc.length === 4 &&
    parts.yygggg.length >= 6,
  );
}

/**
 * Build a WMO-style IWXXM filename when AHL parts are known.
 *
 * Pattern mirrors GTS/AHL packaging: `A_{TT}…_C_{CCCC}_{stamp}.xml`.
 *
 * @param parts - TAC AHL fields
 * @param fallbackXmlName - Name when parts are incomplete
 * @returns Filename ending in `.xml`
 * @example
 * const _ = true;
 */
export function wmoIwxxmFileName(
  parts: {
    tt?: string | null;
    aa?: string | null;
    ii?: string | null;
    cccc?: string | null;
    yygggg?: string | null;
    stamp?: string | null;
  },
  fallbackXmlName: string,
): string {
  const normalized = {
    iwxxmTt: parts.tt ? tacTtToIwxxmTt(parts.tt) : null,
    aa: (parts.aa ?? '').trim().toUpperCase(),
    ii: (parts.ii ?? '').trim(),
    cccc: (parts.cccc ?? '').trim().toUpperCase(),
    yygggg: (parts.yygggg ?? '').trim(),
  };
  if (!ahlPartsReady(normalized)) {
    return ensureXmlName(fallbackXmlName);
  }
  const stamp = (parts.stamp ?? '').trim() || normalized.yygggg.padEnd(14, '0');
  return `A_${normalized.iwxxmTt}${normalized.aa}${normalized.ii}${normalized.cccc}${normalized.yygggg}_C_${normalized.cccc}_${stamp}.xml`;
}

/**
 * Archive name for a WMO bundle zip.
 *
 * @param stem - Optional operator filename stem
 * @returns `*.zip` name
 * @example
 * const _ = true;
 */
export function wmoBundleZipName(stem?: string | null): string {
  const clean = (stem ?? '').trim().replace(/\.zip$/i, '');
  if (!clean) {
    return `${WMO_BUNDLE_STEM}.zip`;
  }
  return `${clean}-wmo-bundle.zip`;
}
