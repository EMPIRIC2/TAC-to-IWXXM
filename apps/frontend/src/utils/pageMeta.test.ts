import { beforeEach, describe, expect, it } from 'vitest';

import { applyPageMeta } from './pageMeta';

const SHELL_HEAD = `
  <title>shell</title>
  <meta name="description" content="shell" />
  <link rel="canonical" href="https://app.tac-to-iwxxm.com/" />
  <meta property="og:title" content="shell" />
  <meta property="og:description" content="shell" />
  <meta property="og:url" content="https://app.tac-to-iwxxm.com/" />
  <meta name="twitter:title" content="shell" />
  <meta name="twitter:description" content="shell" />
`;

function attr(selector: string, name: string): string | null {
  return document.head.querySelector(selector)?.getAttribute(name) ?? null;
}

describe('applyPageMeta', () => {
  beforeEach(() => {
    document.head.innerHTML = SHELL_HEAD;
  });

  it('sets title, description, canonical, and social tags for an indexed page', () => {
    applyPageMeta('visuals');
    expect(document.title).toMatch(/^Live map — /);
    expect(attr('meta[name="description"]', 'content')).toMatch(/world map/);
    expect(attr('link[rel="canonical"]', 'href')).toBe(
      'https://app.tac-to-iwxxm.com/live-map',
    );
    expect(attr('meta[property="og:url"]', 'content')).toBe(
      'https://app.tac-to-iwxxm.com/live-map',
    );
    expect(attr('meta[property="og:title"]', 'content')).toBe(document.title);
    expect(attr('meta[name="twitter:title"]', 'content')).toBe(document.title);
    expect(attr('meta[property="og:description"]', 'content')).toBe(
      attr('meta[name="description"]', 'content'),
    );
    expect(attr('meta[name="twitter:description"]', 'content')).toBe(
      attr('meta[name="description"]', 'content'),
    );
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
  });

  it('adds noindex once for private pages and removes it on an indexed page', () => {
    applyPageMeta('history');
    applyPageMeta('preferences');
    const robots = document.head.querySelectorAll('meta[name="robots"]');
    expect(robots).toHaveLength(1);
    expect(robots[0]).toHaveAttribute('content', 'noindex');
    applyPageMeta('converter');
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
  });

  it('marks the not-found page noindex with its own title', () => {
    applyPageMeta('notFound');
    expect(document.title).toBe('Page not found — TAC to IWXXM');
    expect(attr('meta[name="robots"]', 'content')).toBe('noindex');
  });

  it('leaves the metadata alone for views without a URL', () => {
    applyPageMeta('glossary');
    const title = document.title;
    applyPageMeta('verify');
    applyPageMeta('callback');
    expect(document.title).toBe(title);
  });

  it('does not throw when the shell head tags are absent', () => {
    document.head.innerHTML = '';
    expect(() => applyPageMeta('catalog')).not.toThrow();
    expect(document.title).toMatch(/^Rule catalogs/);
  });
});
