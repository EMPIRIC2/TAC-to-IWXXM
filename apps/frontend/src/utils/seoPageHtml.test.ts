import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { APP_ROUTES, NOT_FOUND_ROUTE, routeForView, type AppRoute } from './appRoutes';
import { renderAllRoutePages, renderRouteHtml } from './seoPageHtml';

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), '../..');
/** The real shell: an edit to index.html that breaks page HTML fails here. */
const shell = readFileSync(join(frontendRoot, 'index.html'), 'utf8');

function count(html: string, needle: string): number {
  return html.split(needle).length - 1;
}

describe('renderRouteHtml', () => {
  it('writes the page title, description, canonical, and social tags', () => {
    const route = routeForView('visuals')!;
    const html = renderRouteHtml(shell, route);
    expect(html).toContain(`<title>${route.title}</title>`);
    expect(html).toContain(
      '<link rel="canonical" href="https://app.tac-to-iwxxm.com/live-map" />',
    );
    expect(html).toMatch(
      /property="og:url"\s+content="https:\/\/app\.tac-to-iwxxm\.com\/live-map"/,
    );
    expect(count(html, route.title)).toBe(3);
    expect(count(html, route.description)).toBe(3);
    expect(html).toContain('<h1>Live map</h1>');
    expect(html).not.toContain('name="robots"');
  });

  it('keeps one title, one canonical, and the app script on every page', () => {
    for (const route of [...APP_ROUTES, NOT_FOUND_ROUTE]) {
      const html = renderRouteHtml(shell, route);
      expect(count(html, '<title>'), route.view).toBe(1);
      expect(count(html, 'rel="canonical"'), route.view).toBe(1);
      expect(html, route.view).toContain('<div id="root"></div>');
      expect(html, route.view).toContain('name="deploy-mark"');
    }
  });

  it('leaves the root page metadata as it was in the shell', () => {
    const html = renderRouteHtml(shell, routeForView('converter')!);
    expect(html).toContain(
      '<title>TAC to IWXXM — Convert aviation weather TAC to IWXXM XML</title>',
    );
    expect(html).toContain(
      '<link rel="canonical" href="https://app.tac-to-iwxxm.com/" />',
    );
    expect(html).toContain('"@type": "SoftwareApplication"');
  });

  it('adds noindex to private and not-found pages only', () => {
    for (const route of [...APP_ROUTES, NOT_FOUND_ROUTE]) {
      const html = renderRouteHtml(shell, route);
      expect(count(html, '<meta name="robots" content="noindex" />'), route.view).toBe(
        route.index ? 0 : 1,
      );
    }
  });

  it('links every indexed page, and no private page, in the no-script fallback', () => {
    const html = renderRouteHtml(shell, routeForView('glossary')!);
    const nav = /<nav aria-label="Pages">.*?<\/nav>/.exec(html)?.[0] ?? '';
    for (const route of APP_ROUTES) {
      expect(nav.includes(`href="${route.path}"`), route.view).toBe(route.index);
    }
    expect(html.indexOf(nav)).toBeGreaterThan(html.indexOf('<noscript>'));
    expect(html.indexOf(nav)).toBeLessThan(html.indexOf('</noscript>'));
  });

  it('escapes HTML in route text', () => {
    const hostile: AppRoute = {
      view: 'glossary',
      path: '/glossary',
      heading: 'A & B',
      title: 'x</title><script>alert(1)</script>',
      description: 'say "hi" & <b>go</b> $1 $&',
      index: true,
    };
    const html = renderRouteHtml(shell, hostile);
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain(
      '<title>x&lt;/title&gt;&lt;script&gt;alert(1)&lt;/script&gt;</title>',
    );
    expect(html).toContain(
      'content="say &quot;hi&quot; &amp; &lt;b&gt;go&lt;/b&gt; $1 $&amp;"',
    );
    expect(html).toContain('<h1>A &amp; B</h1>');
  });

  it.each([
    ['<title>', /<title>[^<]*<\/title>/],
    ['description', /<meta\s+name="description"[^>]*>/],
    ['canonical link', /<link\s+rel="canonical"[^>]*>/],
    ['og:title', /<meta\s+property="og:title"[^>]*>/],
    ['og:description', /<meta\s+property="og:description"[^>]*>/],
    ['og:url', /<meta\s+property="og:url"[^>]*>/],
    ['twitter:title', /<meta\s+name="twitter:title"[^>]*>/],
    ['twitter:description', /<meta\s+name="twitter:description"[^>]*>/],
    ['no-script <h1>', /<h1>[^<]*<\/h1>/],
    ['no-script </article>', /<\/article>/],
  ])('stops the build when the shell has no %s', (label, pattern) => {
    const broken = shell.replace(pattern, '');
    expect(broken).not.toBe(shell);
    expect(() => renderRouteHtml(broken, routeForView('history')!)).toThrow(
      `SEO page build: the shell has no ${label}`,
    );
  });

  it('stops the build on an empty shell', () => {
    expect(() => renderRouteHtml('', routeForView('converter')!)).toThrow(
      /has no <title>/,
    );
  });
});

describe('renderAllRoutePages', () => {
  const pages = renderAllRoutePages(shell);

  it('writes the root shell, one directory index per page, and 404.html', () => {
    expect(pages.map((page) => page.file)).toEqual([
      'index.html',
      'results/index.html',
      'history/index.html',
      'rule-catalogs/index.html',
      'code-names/index.html',
      'glossary/index.html',
      'live-map/index.html',
      'station-health/index.html',
      'live-feed/index.html',
      'dissemination/index.html',
      'preferences/index.html',
      'help/index.html',
      'profile/index.html',
      'privacy/index.html',
      'wis2-setup/index.html',
      'login/index.html',
      'register/index.html',
      'reset-password/index.html',
      '404.html',
    ]);
  });

  it('gives each file its own route metadata', () => {
    const byFile = new Map(pages.map((page) => [page.file, page.html]));
    expect(byFile.get('station-health/index.html')).toContain(
      'href="https://app.tac-to-iwxxm.com/station-health"',
    );
    expect(byFile.get('404.html')).toContain(
      '<title>Page not found — TAC to IWXXM</title>',
    );
    expect(byFile.get('404.html')).toContain('content="noindex"');
  });
});
