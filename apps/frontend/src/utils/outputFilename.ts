/**
 * Helpers for the optional manual-input output filename (#664 / EV-005).
 *
 * The custom name applies to manual-input conversion results only. A blank or
 * unsafe value falls back to the historical `manual_input` default so existing
 * behavior is preserved.
 *
 * EV-057 / #903: empty custom archive name uses a short stem from the first
 * accumulated TAC + ``yyyyMMddHHmmss`` when provided.
 */

/** Default base name when no custom output filename is provided. */
export const DEFAULT_OUTPUT_BASENAME = 'manual_input';

/** Max length of the content-derived ZIP stem when custom name is empty. */
export const ARCHIVE_TAC_STEM_LEN = 8;

// Characters disallowed in filenames across common platforms, plus control chars.
// eslint-disable-next-line no-control-regex
const ILLEGAL_CHARS_RE = /[<>:"/\\|?*\u0000-\u001f]/g;

/**
 * Sanitize a user-supplied output filename into a safe base name.
 *
 * Keeps only the last path segment, drops any trailing extension, removes
 * illegal/control characters, and trims whitespace.
 *
 * @param raw - The raw user input (may be empty, null, or undefined).
 * @returns A safe base name, or {@link DEFAULT_OUTPUT_BASENAME} when empty.
 * @example
 * const _ = true;
 */
export function sanitizeOutputFilename(raw: string | null | undefined): string {
  if (!raw) {
    return DEFAULT_OUTPUT_BASENAME;
  }
  let name = raw.trim();
  // Strip directories — keep the final path segment.
  name = name.split(/[\\/]/).pop() || '';
  // Drop a single trailing extension (e.g. ".xml", ".txt").
  name = name.replace(/\.[^.]+$/, '');
  // Remove illegal/control characters and re-trim.
  name = name.replace(ILLEGAL_CHARS_RE, '').trim();
  return name || DEFAULT_OUTPUT_BASENAME;
}

/**
 * Derive a filesystem-safe ZIP stem from the first accumulated TAC text.
 *
 * Collapses whitespace, strips illegal characters, then takes the first
 * {@link ARCHIVE_TAC_STEM_LEN} characters.
 *
 * @param tac - Raw TAC from the first successful conversion in the batch.
 * @returns A non-empty stem (falls back to ``converted`` when empty after sanitize).
 * @example
 * const _ = true;
 */
export function stemFromFirstTac(tac: string): string {
  const collapsed = tac.replace(/\s+/g, '');
  const cleaned = collapsed.replace(ILLEGAL_CHARS_RE, '');
  const stem = cleaned.slice(0, ARCHIVE_TAC_STEM_LEN);
  return stem || 'converted';
}

/**
 * Make ZIP member names unique when basenames collide (TC-EV-beta-002).
 *
 * First occurrence keeps the original name; later ones get `_2`, `_3`, … before
 * the extension (matching multi-line manual suffix style).
 *
 * @param names - Intended member filenames in download order
 * @returns Same-length list of unique member paths
 * @example
 * const _ = true;
 */
export function uniquifyZipMemberNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((raw) => {
    const name = raw.trim() || 'download.xml';
    if (!used.has(name)) {
      used.add(name);
      return name;
    }
    const dot = name.lastIndexOf('.');
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : '';
    let n = 2;
    let candidate = `${stem}_${n}${ext}`;
    while (used.has(candidate)) {
      n += 1;
      candidate = `${stem}_${n}${ext}`;
    }
    used.add(candidate);
    return candidate;
  });
}
