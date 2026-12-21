/**
 * WIS2 setup API calls and copy helpers.
 * [Corpus: tests] [Corpus: api] [Corpus: dissemination-posture]
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { makeWis2Setup } from '@/test/wis2SetupFixtures';
import { fetchWis2Setup, saveWis2Setup } from './wis2SetupApi';
import { WIS2_SETUP_COPY, WIS2_TEXT, wis2Fill } from './wis2SetupCopy';
import { draftFromSetup, draftToEdit } from './wis2SetupForm';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('wis2SetupApi', () => {
  it('reads the setup with the Bearer token', async () => {
    const setup = makeWis2Setup();
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(setup)));
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchWis2Setup('tok')).resolves.toEqual(setup);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/api\/v1\/wis2-setup$/);
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
  });

  it('saves the setup with PATCH and only editable fields', async () => {
    const setup = makeWis2Setup();
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(setup)));
    vi.stubGlobal('fetch', fetchMock);
    const edit = draftToEdit(draftFromSetup(setup));
    await saveWis2Setup('tok', edit);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.method).toBe('PATCH');
    expect(Object.keys(JSON.parse(init.body as string) as object).sort()).toEqual([
      'catalogue',
      'centre_id',
      'centre_name',
      'contact_email',
      'country',
      'publish',
    ]);
  });
});

describe('wis2SetupCopy', () => {
  it('fills slots and keeps unknown slots', () => {
    expect(wis2Fill('{a} {b}', { a: 1 })).toBe('1 {b}');
  });

  it('lists every string without internal ids', () => {
    expect(WIS2_SETUP_COPY).toHaveLength(Object.keys(WIS2_TEXT).length);
    for (const entry of WIS2_SETUP_COPY) {
      expect(entry.id.startsWith('wis2.')).toBe(true);
      expect(entry.text).not.toMatch(/\b(FR|TC|EV|NFR|TR)-\d|ADR|#\d|\[Corpus/);
    }
  });

  it('never says WIS2 meets the ICAO requirement and asks for no password', () => {
    const all = Object.values(WIS2_TEXT).join(' ');
    expect(all).not.toMatch(/meets? (the )?ICAO|Annex 3|password/i);
    expect(WIS2_TEXT.supplementary).toContain(
      'does not replace sending IWXXM over AMHS',
    );
  });
});
