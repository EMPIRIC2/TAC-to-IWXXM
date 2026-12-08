/**
 * Re-date an advisory demo body (VAA / TCA / SWXA / VONA) to the load time.
 *
 * WMO Annex 3 advisory examples carry a full `YYYYMMDD/HHMMZ` DTG, so the
 * official TCA sample converts to 2004 forever. Operators asked for demo dates
 * to follow the time of conversion. This shifts every date in the body by the
 * whole-day offset between the DTG date and today (UTC), keeping the hours and
 * the relative day spacing of OBS / FCST / NXT stamps. The converter is not
 * involved: real messages keep their explicit dates. [Corpus: product §F27]
 */

const FULL_DTG = /\b(\d{4})(\d{2})(\d{2})\/(\d{2})(\d{2})Z\b/g;
const DAY_HHMM = /\b(\d{2})\/(\d{2})(\d{2})Z\b/g;
const ADVISORY_NR_LINE = /^(\s*ADVISORY NR:\s*)(\d{4})(\/)/gm;
const DTG_LINE = /^\s*DTG:\s*(\d{4})(\d{2})(\d{2})\/\d{4}Z/m;
const MS_PER_DAY = 86_400_000;

/**
 * Build a UTC midnight date.
 *
 * @param year - Four-digit year
 * @param month1 - Month, 1 to 12
 * @param day - Day of month
 * @returns The UTC date
 */
function utcDate(year: number, month1: number, day: number): Date {
  return new Date(Date.UTC(year, month1 - 1, day));
}

/**
 * Zero-pad to two digits.
 *
 * @param n - Non-negative integer
 * @returns Two-character string
 */
function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Format a date as `YYYYMMDD` in UTC.
 *
 * @param d - Date to format
 * @returns Eight-digit date string
 */
function formatYmd(d: Date): string {
  return `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}`;
}

/**
 * Resolve a `DD` day stamp to a full date near the DTG date.
 *
 * Advisory stamps sit within about a day before and two days after the DTG.
 * The candidate in the DTG month wins unless it is more than 15 days away,
 * in which case the neighbouring month is used.
 *
 * @param day - Two-digit day of month from the stamp
 * @param dtg - Issue date from the DTG line
 * @returns The resolved calendar date
 */
function resolveDay(day: number, dtg: Date): Date {
  const sameMonth = utcDate(dtg.getUTCFullYear(), dtg.getUTCMonth() + 1, day);
  const diff = (sameMonth.getTime() - dtg.getTime()) / MS_PER_DAY;
  if (diff > 15) {
    return utcDate(dtg.getUTCFullYear(), dtg.getUTCMonth(), day);
  }
  if (diff < -15) {
    return utcDate(dtg.getUTCFullYear(), dtg.getUTCMonth() + 2, day);
  }
  return sameMonth;
}

/**
 * Shift every date in an advisory body so its DTG falls on `now` (UTC).
 *
 * Bodies without a `DTG: YYYYMMDD/HHMMZ` line are returned unchanged.
 *
 * @param body - Advisory TAC text
 * @param now - Clock used for "today"; defaults to the current time
 * @returns The re-dated body
 * @example
 * // On 2026-12-07: 'DTG: 20040925/1900Z' becomes 'DTG: 20261207/1900Z'
 * const redated = 'DTG: 20261207/1900Z';
 */
export function redateAdvisoryExample(body: string, now: Date = new Date()): string {
  const dtgMatch = DTG_LINE.exec(body);
  if (!dtgMatch) {
    return body;
  }
  const dtg = utcDate(Number(dtgMatch[1]), Number(dtgMatch[2]), Number(dtgMatch[3]));
  const today = utcDate(now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate());
  const offsetMs = today.getTime() - dtg.getTime();
  if (offsetMs === 0) {
    return body;
  }
  const shift = (d: Date): Date => new Date(d.getTime() + offsetMs);

  let out = body.replace(
    FULL_DTG,
    (_m, y: string, mo: string, d: string, hh: string, mi: string) => {
      const shifted = shift(utcDate(Number(y), Number(mo), Number(d)));
      return `${formatYmd(shifted)}/${hh}${mi}Z`;
    },
  );
  out = out.replace(
    DAY_HHMM,
    (m, d: string, hh: string, mi: string, offset: number, whole: string) => {
      // Skip the tail of a full DTG already handled above (preceded by 6 digits).
      if (offset >= 6 && /\d{6}$/.test(whole.slice(0, offset))) {
        return m;
      }
      const shifted = shift(resolveDay(Number(d), dtg));
      return `${pad2(shifted.getUTCDate())}/${hh}${mi}Z`;
    },
  );
  out = out.replace(
    ADVISORY_NR_LINE,
    (_m, lead: string, _year: string, slash: string) => {
      return `${lead}${today.getUTCFullYear()}${slash}`;
    },
  );
  return out;
}
