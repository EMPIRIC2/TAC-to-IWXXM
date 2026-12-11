import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { APP_ROUTES, canonicalUrl } from '@/utils/appRoutes';

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), '../..');

describe('SEO static assets', () => {
  const indexHtml = readFileSync(join(frontendRoot, 'index.html'), 'utf8');
  const robots = readFileSync(join(frontendRoot, 'public/robots.txt'), 'utf8');
  const sitemap = readFileSync(join(frontendRoot, 'public/sitemap.xml'), 'utf8');

  it('index.html exposes description, canonical, Open Graph, and JSON-LD', () => {
    expect(indexHtml).toContain('name="description"');
    expect(indexHtml).toContain('rel="canonical"');
    expect(indexHtml).toContain('property="og:title"');
    expect(indexHtml).toContain('"@type": "SoftwareApplication"');
    expect(indexHtml).toContain('"@type": "FAQPage"');
    expect(indexHtml).toContain('<noscript>');
    expect(indexHtml).toContain('METAR CYYZ');
  });

  it('robots.txt allows search and AI crawlers and points to sitemap', () => {
    expect(robots).toMatch(/User-agent: \*/);
    expect(robots).toMatch(/Allow: \//);
    expect(robots).toMatch(/GPTBot/);
    expect(robots).toContain('Sitemap: https://app.tac-to-iwxxm.com/sitemap.xml');
  });

  it('sitemap.xml lists the canonical app origin', () => {
    expect(sitemap).toContain('https://app.tac-to-iwxxm.com/');
  });

  it('sitemap.xml lists every indexed page once and no private page', () => {
    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs).toEqual(APP_ROUTES.filter((r) => r.index).map(canonicalUrl));
    for (const route of APP_ROUTES.filter((r) => !r.index)) {
      expect(locs).not.toContain(canonicalUrl(route));
    }
  });

  it('index.html head matches the root route record', () => {
    const root = APP_ROUTES.find((route) => route.path === '/')!;
    expect(indexHtml).toContain(`<title>${root.title}</title>`);
    expect(indexHtml).toContain(`content="${root.description}"`);
    expect(indexHtml).toContain(
      `<link rel="canonical" href="${canonicalUrl(root)}" />`,
    );
    expect(indexHtml).not.toContain('name="robots"');
  });
});
