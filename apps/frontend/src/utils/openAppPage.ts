/**
 * Open an app page from code that has no navigation callback (Convert's
 * own buttons): push the path and let the router follow it.
 * [Corpus: system-spec §Page URLs]
 */

/**
 * Go to an app path without a reload.
 *
 * @param path - App path, such as `/help`
 * @example
 * const _ = true;
 */
export function openAppPage(path: string): void {
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}
