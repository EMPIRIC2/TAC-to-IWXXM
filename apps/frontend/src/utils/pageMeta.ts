/**
 * Keep the document title and search metadata in step with the open page.
 * [Corpus: system-spec §Page URLs]
 */

import { canonicalUrl, routeForView, type AppView } from './appRoutes';

const ROBOTS_SELECTOR = 'meta[name="robots"]';

/**
 * Set one attribute on a head element when that element exists.
 */
function setHeadAttribute(selector: string, attribute: string, value: string): void {
  document.head.querySelector(selector)?.setAttribute(attribute, value);
}

/**
 * Add or remove the `noindex` robots tag.
 */
function setNoindex(noindex: boolean): void {
  const existing = document.head.querySelector(ROBOTS_SELECTOR);
  if (!noindex) {
    existing?.remove();
    return;
  }
  const tag = existing ?? document.head.appendChild(document.createElement('meta'));
  tag.setAttribute('name', 'robots');
  tag.setAttribute('content', 'noindex');
}

/**
 * Apply the title, description, canonical URL, and robots tag for a view.
 * Views without their own URL (verify, callback) leave the metadata as it is.
 *
 * @param view - View that is now on screen
 * @example
 * const _ = true;
 */
export function applyPageMeta(view: AppView): void {
  const route = routeForView(view);
  if (!route) {
    return;
  }
  const url = canonicalUrl(route);
  document.title = route.title;
  setHeadAttribute('meta[name="description"]', 'content', route.description);
  setHeadAttribute('link[rel="canonical"]', 'href', url);
  setHeadAttribute('meta[property="og:title"]', 'content', route.title);
  setHeadAttribute('meta[property="og:description"]', 'content', route.description);
  setHeadAttribute('meta[property="og:url"]', 'content', url);
  setHeadAttribute('meta[name="twitter:title"]', 'content', route.title);
  setHeadAttribute('meta[name="twitter:description"]', 'content', route.description);
  setNoindex(!route.index);
}
