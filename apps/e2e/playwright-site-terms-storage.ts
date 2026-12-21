import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/**
 * Site-terms storage state for Playwright (F22 privacy gate).
 *
 * Playwright re-evaluates `playwright.config.ts` in every worker process, so the
 * seeded storage-state file is rewritten on each config load. A fixed path under
 * `apps/e2e/test-results/` let two concurrent runs against different hosts
 * (for example staging and prod live suites) overwrite each other's seeded
 * origin, which made the site-terms gate reappear at random (#1804).
 *
 * The path is now keyed by the configured base URL: stable across the workers
 * of one run, distinct between runs that target different hosts. Runs against
 * the same host write identical content, so sharing the file is harmless.
 */

/** Local origins seeded for the monorepo dev stack (`make test-e2e-playwright-smoke`). */
export const LOCAL_SEED_ORIGINS: readonly string[] = [
  'http://localhost:18000',
  'http://127.0.0.1:18000',
  // UI redesign phase 3 review stack.
  'http://localhost:18130',
  'http://127.0.0.1:18130',
];

const SITE_TERMS_PREFS = JSON.stringify({
  schemaVersion: 2,
  necessary: true,
  analytics: false,
  marketing: false,
  workHistoryLocal: true,
  saleOrSharingOptOut: false,
  targetedAdvertisingOptOut: false,
  noticeAcknowledgedAt: null,
  noticeSchemaVersion: null,
  termsAcknowledgedAt: '2026-01-01T00:00:00.000Z',
});

/**
 * A stored "No thanks" consent choice so the first-visit consent banner
 * (fixed to the bottom of the window) does not cover controls in specs that
 * are not about consent. The consent spec clears it. [Corpus: fr FR-100]
 */
const CONSENT_RECORD = JSON.stringify({
  analytics: false,
  errorReports: false,
  recordedAt: '2026-12-18T00:00:00.000Z',
  source: 'banner',
});

/** Origins to seed: local dev stack plus the configured base URL origin. */
export function siteTermsSeedOrigins(baseUrl: string): string[] {
  const origins = new Set<string>(LOCAL_SEED_ORIGINS);
  try {
    origins.add(new URL(baseUrl).origin);
  } catch {
    // Keep the local origins when the base URL is not absolute.
  }
  return [...origins];
}

/** Playwright storage-state document seeding accepted site terms for each origin. */
export function buildSiteTermsStorageState(baseUrl: string): {
  cookies: never[];
  origins: { origin: string; localStorage: { name: string; value: string }[] }[];
} {
  return {
    cookies: [],
    origins: siteTermsSeedOrigins(baseUrl).map((origin) => ({
      origin,
      localStorage: [
        { name: 'tac_privacy_preferences', value: SITE_TERMS_PREFS },
        { name: 'tac-to-iwxxm.consent', value: CONSENT_RECORD },
      ],
    })),
  };
}

/** Short stable key for a base URL (origin when parseable, else the raw string). */
export function siteTermsStorageKey(baseUrl: string): string {
  let subject = baseUrl;
  try {
    subject = new URL(baseUrl).origin;
  } catch {
    // Hash the raw string when the base URL is not absolute.
  }
  return createHash('sha256').update(subject).digest('hex').slice(0, 16);
}

/**
 * Per-base-URL storage-state path outside the repo tree.
 *
 * `tmpRoot` defaults to the OS temp dir; tests pass an explicit root.
 */
export function siteTermsStorageStatePath(
  baseUrl: string,
  tmpRoot: string = os.tmpdir(),
): string {
  return path.join(
    tmpRoot,
    'metar-e2e-site-terms',
    `site-terms-storage-${siteTermsStorageKey(baseUrl)}.json`,
  );
}

/** Write the seeded storage state for `baseUrl` and return its path. */
export function writeSiteTermsStorageState(
  baseUrl: string,
  tmpRoot: string = os.tmpdir(),
): string {
  const outPath = siteTermsStorageStatePath(baseUrl, tmpRoot);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(buildSiteTermsStorageState(baseUrl)));
  return outPath;
}
