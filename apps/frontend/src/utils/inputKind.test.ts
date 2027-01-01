import { describe, expect, it } from 'vitest';
import { looksLikeCollectIwxxm, looksLikeIwxxmDocument } from './inputKind';

describe('inputKind', () => {
  it('detects COLLECT IWXXM', () => {
    const xml =
      '<?xml version="1.0"?>\n<collect:MeteorologicalBulletin xmlns:collect="http://def.wmo.int/collect/1.2" xmlns:iwxxm="http://icao.int/iwxxm/3.0">';
    expect(looksLikeCollectIwxxm(xml)).toBe(true);
  });

  it('detects collect wrappers from a bare <collect tag', () => {
    expect(looksLikeCollectIwxxm('<collect xmlns="urn:example"/>')).toBe(true);
  });

  it('returns false for non-XML text in looksLikeIwxxmDocument', () => {
    expect(looksLikeIwxxmDocument('METAR KJFK')).toBe(false);
  });

  it('handles alternative headers, compressed extensions, and IWXXM XML without COLLECT', () => {
    expect(
      looksLikeCollectIwxxm(
        '<collect:MeteorologicalBulletin xmlns:iwxxm="https://icao.int/iwxxm"/>',
      ),
    ).toBe(true);
    expect(looksLikeCollectIwxxm('<collect:Bulletin/>')).toBe(true);
    expect(looksLikeCollectIwxxm('not a bulletin')).toBe(false);
    expect(looksLikeIwxxmDocument('<iwxxm:METAR xmlns:iwxxm="example"/>')).toBe(true);
    expect(
      looksLikeIwxxmDocument('<collect:MeteorologicalBulletin xmlns:iwxxm="x"/>'),
    ).toBe(false);
  });
});
