import { createSign, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import type { APIRequestContext, Page } from '@playwright/test';

/**
 * Local sign-in for the Beta page specs (Station health schedules and
 * incidents, Dissemination, WIS2 setup).
 *
 * The local API verifies tokens against `SUPABASE_JWKS_URL`. For these specs
 * it points at a JWKS made for local testing only, and this helper signs
 * short-lived RS256 tokens with the matching private key. The key never
 * leaves the developer machine (`.tmp/` is not in git) and cannot sign in to
 * any hosted environment. [Corpus: tests] [Corpus: tech-spec TR-15 TR-16]
 */

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** Private key that matches the local test JWKS. */
const KEY_PATH =
  process.env.BETA_E2E_JWT_KEY ??
  path.resolve(HERE, '../../.tmp/phase4-auth/test-private.pem');

/** Key id in the local test JWKS. */
const KEY_ID = process.env.BETA_E2E_JWT_KID ?? 'phase4-local';

/** API base for the Beta page specs. */
export const BETA_API =
  process.env.PLAYWRIGHT_API_BASE_URL?.replace(/\/$/, '') ?? 'http://localhost:18141';

/**
 * Whether the local signing key exists, so specs can skip with a reason.
 */
export function betaAuthAvailable(): boolean {
  return fs.existsSync(KEY_PATH);
}

/**
 * Base64url encode a buffer or string.
 */
function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

/**
 * Sign a test access token for one operator id.
 */
export function mintBetaToken(sub: string, ttlSeconds = 3600): string {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: KEY_ID }));
  const payload = b64url(
    JSON.stringify({
      sub,
      email: `${sub}@example.test`,
      role: 'authenticated',
      aud: 'authenticated',
      iat: now,
      exp: now + ttlSeconds,
      jti: randomUUID(),
    }),
  );
  const signer = createSign('RSA-SHA256');
  signer.update(`${header}.${payload}`);
  const signature = signer.sign(fs.readFileSync(KEY_PATH)).toString('base64url');
  return `${header}.${payload}.${signature}`;
}

/**
 * Make the app start signed in as one operator, before any page script runs.
 */
export async function signInBeta(page: Page, sub: string): Promise<string> {
  const token = mintBetaToken(sub);
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  await page.addInitScript(
    ({ jwt, exp }) => {
      window.localStorage.setItem('access_token', jwt);
      window.localStorage.setItem('refresh_token', 'local-test-refresh');
      window.localStorage.setItem('expires_at', String(exp));
    },
    { jwt: token, exp: expiresAt },
  );
  return token;
}

/**
 * Seed the theme and display preferences once (a reload keeps what the
 * test changed). "Show Beta features" is on unless the caller says no.
 */
export async function seedBetaDisplay(
  page: Page,
  theme = 'light',
  preferences: Record<string, unknown> = {},
): Promise<void> {
  await page.addInitScript(
    ([themeValue, stored]) => {
      if (localStorage.getItem('theme') === null) {
        localStorage.setItem('theme', themeValue);
        localStorage.setItem('tac-to-iwxxm.display-preferences', stored);
      }
    },
    [theme, JSON.stringify({ showBeta: true, ...preferences })] as const,
  );
}

/**
 * Call the local API as one operator.
 */
export async function betaApi(
  request: APIRequestContext,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  apiPath: string,
  options: { token?: string; data?: unknown } = {},
) {
  return request.fetch(`${BETA_API}/api/v1${apiPath}`, {
    method,
    headers: options.token ? { Authorization: `Bearer ${options.token}` } : {},
    data: options.data,
  });
}
