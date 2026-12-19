/**
 * Save a value as a JSON file in the browser's downloads.
 * [Corpus: fr FR-098 FR-100]
 */

/**
 * Download `value` as pretty-printed JSON.
 *
 * @param filename - File name to suggest
 * @param value - Value to write
 * @example
 * const _ = true;
 */
export function downloadJson(filename: string, value: unknown): void {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
