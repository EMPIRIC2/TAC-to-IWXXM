/**
 * TC-UIR-COPY-001: owner to-dos such as `[Confirm with CMO]` never reach the
 * pages. The design used them as notes to the owner; production text must not
 * carry them. Covers all page source and the data files it imports.
 * [Corpus: ui-style] [Corpus: tests TC-UIR-COPY-001]
 */
import { describe, expect, it } from 'vitest';

const SOURCES = import.meta.glob<string>(
  [
    '../**/*.{ts,tsx,json}',
    '!../**/*.test.{ts,tsx}',
    '!../generated/**',
    '!../test/**',
  ],
  { query: '?raw', import: 'default', eager: true },
);

/** An owner to-do in square brackets, in any case. */
const OWNER_TODO = /\[(?:to )?confirm\b(?!\w*,)[^\]]*\]/i;

function withoutComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

describe('TC-UIR-COPY-001 owner to-dos', () => {
  it('matches the notes the design used', () => {
    expect('Target 95% [Confirm CMO target]').toMatch(OWNER_TODO);
    expect('CMO criteria [to confirm]').toMatch(OWNER_TODO);
    expect('Audit report [confirm]').toMatch(OWNER_TODO);
    expect('const [confirm, setConfirm] = useState(false)').not.toMatch(OWNER_TODO);
  });

  it('finds none in page source or its data files', () => {
    const files = Object.keys(SOURCES);
    expect(files.length).toBeGreaterThan(200);
    expect(
      files.filter((path) => OWNER_TODO.test(withoutComments(SOURCES[path]!))),
    ).toEqual([]);
  });
});
