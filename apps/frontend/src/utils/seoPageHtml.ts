/**
 * Build-time page HTML: one file per route, each with its own title,
 * description, canonical URL, social tags, and no-script page links.
 *
 * `vite.config.ts` calls `renderAllRoutePages` on the built shell. A shell
 * that lacks an expected tag stops the build (no silent wrong metadata).
 * Relative imports only: the Vite config loads this module without aliases.
 * [Corpus: system-spec §Page URLs]
 */

import { APP_ROUTES, NOT_FOUND_ROUTE, canonicalUrl, type AppRoute } from './appRoutes';

/**
 * One HTML file to write below the build output directory.
 * @example
 * const _ = true;
 */
export interface RoutePageFile {
  /** Path relative to the build output directory. */
  file: string;
  /** Full HTML document. */
  html: string;
}

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
};

/**
 * Escape text for HTML content and double-quoted attributes.
 */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, (char) => HTML_ESCAPES[char] as string);
}

/**
 * Replace the text between two captured groups. Throw when the tag is absent.
 */
function replaceTag(
  html: string,
  pattern: RegExp,
  value: string,
  label: string,
): string {
  if (!pattern.test(html)) {
    throw new Error(`SEO page build: the shell has no ${label}`);
  }
  return html.replace(
    pattern,
    (_match, before: string, after: string) => `${before}${value}${after}`,
  );
}

/**
 * Build the regular expression for a `<meta>` tag with one key attribute.
 */
function metaPattern(keyAttribute: string, key: string): RegExp {
  return new RegExp(`(<meta\\s+${keyAttribute}="${key}"\\s+content=")[^"]*(")`);
}

/**
 * Build the no-script list of links to every indexable page.
 */
function pageLinksHtml(): string {
  const items = APP_ROUTES.filter((route) => route.index)
    .map((route) => `<li><a href="${route.path}">${escapeHtml(route.heading)}</a></li>`)
    .join('');
  return `<nav aria-label="Pages"><ul>${items}</ul></nav>`;
}

/**
 * Write one route's metadata into the app shell HTML.
 *
 * @param shell - Built `index.html`
 * @param route - Route to render
 * @returns HTML document for that route
 * @example
 * const _ = true;
 */
export function renderRouteHtml(shell: string, route: AppRoute): string {
  const title = escapeHtml(route.title);
  const description = escapeHtml(route.description);
  const url = escapeHtml(canonicalUrl(route));
  const robots = route.index ? '' : '<meta name="robots" content="noindex" />\n    ';

  let html = shell;
  html = replaceTag(html, /(<title>)[^<]*(<\/title>)/, title, '<title>');
  html = replaceTag(
    html,
    metaPattern('name', 'description'),
    description,
    'description',
  );
  html = replaceTag(
    html,
    /()<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>()/,
    `${robots}<link rel="canonical" href="${url}" />`,
    'canonical link',
  );
  html = replaceTag(html, metaPattern('property', 'og:title'), title, 'og:title');
  html = replaceTag(
    html,
    metaPattern('property', 'og:description'),
    description,
    'og:description',
  );
  html = replaceTag(html, metaPattern('property', 'og:url'), url, 'og:url');
  html = replaceTag(html, metaPattern('name', 'twitter:title'), title, 'twitter:title');
  html = replaceTag(
    html,
    metaPattern('name', 'twitter:description'),
    description,
    'twitter:description',
  );
  html = replaceTag(
    html,
    /(<h1>)[^<]*(<\/h1>)/,
    escapeHtml(route.heading),
    'no-script <h1>',
  );
  html = replaceTag(
    html,
    /()<\/article>()/,
    `${pageLinksHtml()}</article>`,
    'no-script </article>',
  );
  return html;
}

/**
 * Render every page file: the root shell, one `index.html` per route
 * directory, and `404.html` for unknown paths.
 *
 * @param shell - Built `index.html`
 * @returns Files to write below the build output directory
 * @example
 * const _ = true;
 */
export function renderAllRoutePages(shell: string): RoutePageFile[] {
  const pages = APP_ROUTES.map((route) => ({
    file: route.path === '/' ? 'index.html' : `${route.path.slice(1)}/index.html`,
    html: renderRouteHtml(shell, route),
  }));
  pages.push({ file: '404.html', html: renderRouteHtml(shell, NOT_FOUND_ROUTE) });
  return pages;
}
