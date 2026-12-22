/**
 * TC-SH-017 - `?station=` deep link sync.
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  liveMapHrefForStation,
  liveMapSearchForStation,
  readStationFromUrl,
  writeStationToUrl,
} from './stationHealthUrl';

describe('stationHealthUrl', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('reads a valid station from the query and ignores junk', () => {
    window.history.replaceState(null, '', '/?station=ttpp');
    expect(readStationFromUrl()).toBe('TTPP');
    window.history.replaceState(null, '', '/?station=not-valid');
    expect(readStationFromUrl()).toBe('');
    window.history.replaceState(null, '', '/');
    expect(readStationFromUrl()).toBe('');
  });

  it('writes, keeps, and clears the parameter without touching other params', () => {
    window.history.replaceState(null, '', '/?view=stations#top');
    writeStationToUrl('mzbz');
    expect(window.location.search).toBe('?view=stations&station=MZBZ');
    expect(window.location.hash).toBe('#top');
    writeStationToUrl('MZBZ');
    expect(window.location.search).toBe('?view=stations&station=MZBZ');
    writeStationToUrl(null);
    expect(window.location.search).toBe('?view=stations');
    writeStationToUrl('');
    expect(window.location.search).toBe('?view=stations');
  });

  it('builds the Live map fallback link', () => {
    expect(liveMapHrefForStation('ttpp')).toBe('/live-map?station=TTPP');
    expect(liveMapSearchForStation('ttpp')).toBe('?station=TTPP');
  });
});
