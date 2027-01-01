import { describe, it, expect } from 'vitest';
import {
  DEFAULT_OUTPUT_BASENAME,
  sanitizeOutputFilename,
  stemFromFirstTac,
  uniquifyZipMemberNames,
} from './outputFilename';

describe('sanitizeOutputFilename', () => {
  it('falls back to the default for blank or missing input', () => {
    expect(sanitizeOutputFilename('')).toBe(DEFAULT_OUTPUT_BASENAME);
    expect(sanitizeOutputFilename('   ')).toBe(DEFAULT_OUTPUT_BASENAME);
    expect(sanitizeOutputFilename(null)).toBe(DEFAULT_OUTPUT_BASENAME);
    expect(sanitizeOutputFilename(undefined)).toBe(DEFAULT_OUTPUT_BASENAME);
  });

  it('trims surrounding whitespace', () => {
    expect(sanitizeOutputFilename('  report  ')).toBe('report');
  });

  it('strips directory separators and keeps the last segment', () => {
    expect(sanitizeOutputFilename('my/output')).toBe('output');
    expect(sanitizeOutputFilename('a\\b\\c')).toBe('c');
    expect(sanitizeOutputFilename('../../etc/passwd')).toBe('passwd');
    expect(sanitizeOutputFilename('///')).toBe(DEFAULT_OUTPUT_BASENAME);
  });

  it('drops a user-supplied extension', () => {
    expect(sanitizeOutputFilename('weather.xml')).toBe('weather');
    expect(sanitizeOutputFilename('report.txt')).toBe('report');
  });

  it('removes illegal filename characters', () => {
    expect(sanitizeOutputFilename('bad<>:"|?*name')).toBe('badname');
  });

  it('falls back to the default when only illegal characters remain', () => {
    expect(sanitizeOutputFilename('<<>>')).toBe(DEFAULT_OUTPUT_BASENAME);
  });
});

describe('stemFromFirstTac', () => {
  it('takes the first 8 non-whitespace sanitized chars', () => {
    expect(stemFromFirstTac('METAR KJFK 011200Z')).toBe('METARKJF');
  });

  it('falls back to converted when empty', () => {
    expect(stemFromFirstTac('')).toBe('converted');
    expect(stemFromFirstTac('   ')).toBe('converted');
    expect(stemFromFirstTac('<>:"|?*')).toBe('converted');
  });
});

describe('uniquifyZipMemberNames (TC-EV-beta-002)', () => {
  it('keeps unique names and suffixes collisions', () => {
    expect(
      uniquifyZipMemberNames([
        'test.xml',
        'test.xml',
        'test.xml',
        'other.xml',
        'test.xml',
      ]),
    ).toEqual(['test.xml', 'test_2.xml', 'test_3.xml', 'other.xml', 'test_4.xml']);
  });

  it('handles names without an extension', () => {
    expect(uniquifyZipMemberNames(['a', 'a'])).toEqual(['a', 'a_2']);
  });

  it('avoids colliding with an already-present _N suffix', () => {
    expect(uniquifyZipMemberNames(['foo.xml', 'foo_2.xml', 'foo.xml'])).toEqual([
      'foo.xml',
      'foo_2.xml',
      'foo_3.xml',
    ]);
  });

  it('defaults blank names to download.xml and uniquifies them', () => {
    expect(uniquifyZipMemberNames(['', '  ', 'download.xml'])).toEqual([
      'download.xml',
      'download_2.xml',
      'download_3.xml',
    ]);
  });

  it('handles unicode and long basenames without collision (TC-EV-verify-003)', () => {
    const long = `${'a'.repeat(180)}.xml`;
    expect(uniquifyZipMemberNames(['café.xml', 'café.xml', long, long])).toEqual([
      'café.xml',
      'café_2.xml',
      long,
      long.replace(/\.xml$/, '_2.xml'),
    ]);
  });
});
