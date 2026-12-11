/**
 * Keep the Station health `?station=` query in sync with the open station panel.
 * [Corpus: product §F39]
 */

const ICAO_RE = /^[A-Z][A-Z0-9]{3}$/;

/** Query parameter that names the open station panel. */
export const STATION_HEALTH_URL_PARAM = 'station';

/**
 * Read the station panel ICAO from the page URL.
 *
 * @returns Upper-case ICAO id or empty string
 * @example
 * const _ = true;
 */
export function readStationFromUrl(): string {
  const params = new URLSearchParams(window.location.search);
  const raw = (params.get(STATION_HEALTH_URL_PARAM) ?? '').trim().toUpperCase();
  return ICAO_RE.test(raw) ? raw : '';
}

/**
 * Write (or clear) the station panel ICAO in the page URL without a reload.
 *
 * @param icao - ICAO id to set, or empty / null to remove the parameter
 * @example
 * const _ = true;
 */
export function writeStationToUrl(icao: string | null): void {
  const url = new URL(window.location.href);
  const code = (icao ?? '').trim().toUpperCase();
  if (code) {
    url.searchParams.set(STATION_HEALTH_URL_PARAM, code);
  } else {
    url.searchParams.delete(STATION_HEALTH_URL_PARAM);
  }
  const next = `${url.pathname}${url.search}${url.hash}`;
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (next !== current) {
    window.history.replaceState(window.history.state, '', next);
  }
}

/**
 * Build the Live map query string that centres the map on a station.
 *
 * @param icao - ICAO id
 * @returns `?station=` query string
 * @example
 * const _ = true;
 */
export function liveMapSearchForStation(icao: string): string {
  const params = new URLSearchParams({
    [STATION_HEALTH_URL_PARAM]: icao.toUpperCase(),
  });
  return `?${params.toString()}`;
}

/**
 * Build the Live map link for a station when no in-app callback exists.
 *
 * @param icao - ICAO id
 * @returns Same-origin `/live-map?station=` path
 * @example
 * const _ = true;
 */
export function liveMapHrefForStation(icao: string): string {
  return `/live-map${liveMapSearchForStation(icao)}`;
}
