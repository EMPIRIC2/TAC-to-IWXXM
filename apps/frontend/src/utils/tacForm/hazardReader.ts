/**
 * Read a SIGMET or AIRMET as fields with their place in the text. Each field
 * that is found is covered, so the next pattern cannot read it again.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import { HAZARD_ORDER, hazardChoices } from './hazard';
import type { HazardReportType, TacField, TacForm, TacPin } from './types';

/** Stands for text that belongs to a field. */
const HELD = '\u0001';
const CORNER = '[NS]\\d[^\\s-]*(?:\\s+[EW]\\d[^\\s-]*)?';
const HEIGHT = '(?:FL\\d{1,4}|\\d{2,5}(?:FT|M)?)';

/** Words before a value, the value, and words after it. */
type Pattern = readonly [string, string, string];

const word = (value: string): Pattern => ['', `\\b(?:${value})\\b`, ''];

const PATTERNS = {
  type: word('SIGMET|AIRMET'),
  sval: ['\\bVALID\\s+', '[\\d/][^\\s-]*', ''],
  mwo: ['', '\\b[A-Z]{4}', `\\s?-(?=\\s|${HELD}|$)`],
  volcano: [
    '\\bVA\\s+ERUPTION\\s+',
    `(?!PSN\\b|VA\\s+CLD\\b)[^${HELD}]+?(?=\\s+(?:PSN|VA\\s+CLD)\\b|\\s*(?:${HELD}|$))`,
    '',
  ],
  vpsn: ['\\bPSN\\s+', CORNER, ''],
  cpsn: ['\\bPSN\\s+', CORNER, ''],
  CB: word('CB'),
  cause: ['\\(\\s*', '[^)]+?', '\\s*\\)'],
  at: ['\\bAT\\s+', '\\d\\S*', ''],
  extent: word('WI\\s+\\d+\\s*(?:NM|KM)\\s+OF\\s+(?:TC\\s+)?CENTRE'),
  area: ['\\bWI\\s+', `${CORNER}(?:\\s*-\\s*${CORNER})*`, ''],
  mov: ['\\bMOV\\s+', '[NESW]{1,3}\\b(?:\\s+\\d\\S*)?', ''],
  still: word('STNR'),
  lev: [
    '',
    `\\b(?:(?:TOP\\s+)?ABV\\s+|TOP\\s+|BLW\\s+)?(?:SFC|${HEIGHT})(?:/${HEIGHT})?(?![A-Z\\d/])`,
    '',
  ],
  chg: word('NC|INTSF|WKN'),
} satisfies Record<string, Pattern>;

/** Words around a value that is held in its field. */
const HELD_WORDS: Record<string, [RegExp, RegExp] | undefined> = {
  sval: [/\bVALID\s+$/, /^/],
  mwo: [/$/, /^\s?-/],
  volcano: [/\bVA\s+ERUPTION\s+$/, /^/],
  vpsn: [/\bPSN\s+$/, /^/],
  cpsn: [/\bPSN\s+$/, /^/],
  cause: [/\(\s*$/, /^\s*\)/],
  at: [/\bAT\s+$/, /^/],
  area: [/\bWI\s+$/, /^/],
  mov: [/\bMOV\s+$/, /^/],
};

/** Reads one report. */
class Reader {
  readonly fields: TacField[] = [];
  private text: string;

  /**
   * Reader of one report.
   * @param type - Report type
   * @param tac - Report text
   */
  constructor(
    private readonly type: HazardReportType,
    private readonly tac: string,
  ) {
    const close = tac.indexOf('=');
    this.text = close < 0 ? tac : tac.slice(0, close);
  }

  /** Field that was found, or undefined. */
  private get(id: string): TacField | undefined {
    return this.fields.find((field) => field.id === id);
  }

  /** Add a field and cover its text. */
  private add(id: string, place: Omit<TacField, 'id' | 'text'>): void {
    const { start, end, groupStart, groupEnd } = place;
    this.fields.push({ id, text: this.tac.slice(start, end), ...place });
    this.text =
      this.text.slice(0, groupStart) +
      HELD.repeat(groupEnd - groupStart) +
      this.text.slice(groupEnd);
  }

  /** Keep the places that the operator types in. */
  hold(pins: TacPin[]): void {
    for (const { id, start, end } of pins) {
      const text = this.text.slice(start, end);
      if (text.trim() !== '') {
        const [before, after] = HELD_WORDS[id] ?? [/$/, /^/];
        const lead = before.exec(this.text.slice(0, start))?.[0] ?? '';
        const tail = after.exec(this.text.slice(end))?.[0] ?? '';
        const groupStart = start - lead.length;
        this.add(id, { start, end, groupStart, groupEnd: end + tail.length });
      }
    }
  }

  /**
   * Find a field between two places of the text.
   * @param id - Field
   * @param pattern - Its text
   * @param from - First place
   * @param to - Last place
   */
  private take(id: string, pattern: Pattern, from: number, to: number): void {
    if (this.get(id)) {
      return;
    }
    const [lead, value, tail] = pattern;
    const match = new RegExp(`(${lead})(${value})(${tail})`).exec(
      this.text.slice(from, to),
    );
    if (match) {
      const groupStart = from + match.index;
      const start = groupStart + (match[1] as string).length;
      const end = start + (match[2] as string).length;
      const groupEnd = groupStart + match[0].length;
      this.add(id, { start, end, groupStart, groupEnd });
    }
  }

  /** Find a field that is the next text after a place. */
  private takeNext(id: string, value: string, from: number, to: number): void {
    const gap = /^\s*/.exec(this.text.slice(from, to)) as RegExpExecArray;
    this.take(id, ['^', value, ''], from + gap[0].length, to);
  }

  /** Place of a word after another place, or the end of the text. */
  private placeOf(pattern: RegExp, from: number): number {
    const found = this.text.slice(from).search(pattern);
    return found < 0 ? this.text.length : from + found;
  }

  /** End of the last of some fields, or the start of the text. */
  private endOf(...ids: string[]): number {
    return Math.max(0, ...ids.map((id) => this.get(id)?.groupEnd ?? 0));
  }

  /** `TTZP SIGMET 2 VALID 241200/241600 TTPP-` */
  private heading(): void {
    const end = this.text.length;
    this.take('type', PATTERNS.type, 0, end);
    const type = this.get('type');
    if (!type) {
      return;
    }
    this.take('unit', ['', '\\b[A-Z\\d]+(?=\\s*$)', ''], 0, type.start);
    const from = this.endOf('type');
    this.takeNext('seq', '(?!VALID\\b)[A-Z\\d]+(?![A-Z\\d-])', from, end);
    this.take('sval', PATTERNS.sval, from, end);
    this.take('mwo', PATTERNS.mwo, from, this.placeOf(/\bWI\b/, from));
  }

  /** Hazard, with the groups that only this hazard has. */
  private hazard(from: number, to: number): void {
    const codes = hazardChoices(this.type)
      .map(({ code }) => code.replace(/[()]/g, '\\$&').replace(/ /g, '\\s+'))
      .sort((a, b) => b.length - a.length);
    this.take('volcano', PATTERNS.volcano, from, to);
    this.take('phen', ['', `\\b(?:${codes.join('|')})(?![A-Z])`, ''], from, to);
    const hazard = this.get('phen')?.text.replace(/\s+/g, ' ');
    const next = this.endOf('phen');
    if (hazard === 'TC') {
      const name = `(?!PSN\\b|CB\\b)[^${HELD}]+?(?=\\s+(?:PSN|CB)\\b|\\s*(?:${HELD}|$))`;
      this.takeNext('cname', name, next, to);
      this.take('cpsn', PATTERNS.cpsn, next, to);
      this.take('CB', PATTERNS.CB, next, to);
    } else if (hazard === 'VA CLD') {
      this.take('vpsn', PATTERNS.vpsn, from, to);
    } else {
      this.surface(hazard, next, to);
    }
  }

  /** Value of a surface hazard: `040/40KT`, `1500M (BR)` or `400/3000FT`. */
  private surface(hazard: string | undefined, from: number, to: number): void {
    const names: Record<string, string> = {
      'SFC WIND': 'hwind',
      'SFC VIS': 'hvis',
      'BKN CLD': 'base',
      'OVC CLD': 'base',
    };
    const id = names[hazard ?? ''];
    if (id) {
      this.takeNext(id, `[^\\s(${HELD}]+`, from, to);
    }
    if (id === 'hvis') {
      this.take('cause', PATTERNS.cause, from, to);
    }
  }

  /** Words between the region and the status that no list has. */
  private typedHazard(from: number): void {
    const status = this.get('stat')?.groupStart;
    if (status !== undefined) {
      const value = `(?!CNL\\b)[^${HELD}]+?(?=\\s*(?:${HELD}|$))`;
      this.takeNext('phen', value, from, status);
    }
  }

  /** Read the report; the text from `forecast` on has no fields. */
  read(): void {
    this.heading();
    const body = this.endOf('type', 'seq', 'sval', 'mwo');
    const end = this.text.length;
    const region = `[A-Z]{4}\\s[^${HELD}]*?\\b(?:FIR|UIR|CTA)(?:/(?:FIR|UIR))?\\b`;
    this.takeNext('fir', region, body, end);
    const area = this.placeOf(/\bWI\b/, body);
    this.take('stat', word('OBS\\s+AND\\s+FCST|OBS|FCST'), body, area);
    const status = this.get('stat');
    const forecast = this.placeOf(/\bFCST\b/, status?.end ?? area);
    this.hazard(this.endOf('fir', 'mwo'), status?.start ?? Math.min(area, forecast));
    this.typedHazard(this.endOf('fir', 'mwo'));
    this.take('at', PATTERNS.at, body, Math.min(area, forecast));
    for (const id of ['extent', 'area', 'mov', 'lev', 'chg'] as const) {
      this.take(id, PATTERNS[id], body, forecast);
    }
    this.take('mov', PATTERNS.still, body, forecast);
    this.fields.sort((a, b) => a.start - b.start);
  }

  /** Text that is in no field. */
  rest(): TacField[] {
    const words = new RegExp(`[^\\s${HELD}]+(?:\\s+[^\\s${HELD}]+)*`, 'g');
    return Array.from(this.text.matchAll(words), (match) => {
      const start = match.index;
      const end = start + match[0].length;
      return { id: '', start, end, groupStart: start, groupEnd: end, text: match[0] };
    });
  }
}

/**
 * Read a SIGMET or AIRMET as fields. A second forecast part has no fields.
 * @param type - Report type
 * @param tac - Report text
 * @param pins - Places that stay in their field
 * @example
 * // readHazard('SIGMET', 'TTZP SIGMET 2 VALID 241200/241600 TTPP-=', []).fields.length; // 5
 */
export function readHazard(
  type: HazardReportType,
  tac: string,
  pins: TacPin[],
): TacForm {
  const reader = new Reader(type, tac);
  reader.hold(pins.filter((pin) => HAZARD_ORDER.includes(pin.id)));
  reader.read();
  return { tac, fields: reader.fields, other: reader.rest() };
}
