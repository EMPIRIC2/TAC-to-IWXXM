/**
 * Read a METAR, SPECI or TAF as fields with their place in the text.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import { continues, fieldNameOf, REPEAT_LIMIT } from './groups';
import type { LineReportType, TacField, TacForm, TacPin } from './types';
import { pathOf } from './types';

interface Token {
  text: string;
  start: number;
  end: number;
  pin: string | undefined;
}

const CHANGE = /^(?:BECMG|TEMPO|PROB\d\d|FM\S*)$/;
const HEAD_WORDS = ['COR', 'AMD'];
const TAF_FIELDS = new Set(['wind', 'vis', 'wx', 'cloud']);

/** Text of the first report, without its equals sign. */
function firstReport(tac: string): string {
  const close = tac.indexOf('=');
  return close < 0 ? tac : tac.slice(0, close);
}

/** Whether a group is the second half of `1 1/2SM`. */
function isHalfMile(last: Token | undefined, text: string): last is Token {
  return /^\d\/\d{1,2}SM$/.test(text) && /^\d$/.test(last?.text ?? '');
}

/** Split the first report of the text into groups. */
function tokensOf(tac: string, pins: TacPin[]): Token[] {
  const text = firstReport(tac);
  const tokens: Token[] = [];
  for (const match of text.matchAll(/\S+/g)) {
    const start = match.index;
    const pin = pins.find((one) => one.start <= start && one.end > start);
    const end = pin?.end ?? start + match[0].length;
    const last = tokens.at(-1);
    if (!pin && isHalfMile(last, match[0])) {
      last.end = end;
      last.text = text.slice(last.start, end);
    } else if (start >= (last?.end ?? 0)) {
      // The words of a held place are one group.
      tokens.push({ text: text.slice(start, end), start, end, pin: pin?.id });
    }
  }
  return tokens;
}

/** Reads the groups from left to right. */
class Reader {
  readonly fields: TacField[] = [];
  readonly other: TacField[] = [];
  private row = -1;
  private next = 0;

  /**
   * Reader of one report.
   * @param type - Report type
   * @param tokens - Groups
   * @param reserved - Empty boxes that keep their number
   */
  constructor(
    private readonly type: LineReportType,
    private readonly tokens: Token[],
    private readonly reserved: ReadonlySet<string>,
  ) {}

  /** Group that is some places after the next one. */
  private peek(offset = 0): Token | undefined {
    return this.tokens[this.next + offset];
  }

  /** Id of a field in the part that is read now. */
  private path(name: string): string {
    return this.row < 0 ? name : `${this.row}.${name}`;
  }

  /** Add a field that goes from one group to another. */
  private add(id: string, from: Token, to: Token = from, lead = from.start): void {
    this.fields.push({
      id,
      start: from.start,
      end: to.end,
      groupStart: lead,
      groupEnd: to.end,
      text: '',
    });
  }

  /** Take the next group for a field when it fits or is held there. */
  private take(id: string, fits: RegExp): void {
    const token = this.peek();
    if (token && (token.pin ? token.pin === id : fits.test(token.text))) {
      this.add(id, token);
      this.next += 1;
    }
  }

  /** Read the groups that come first in each report. */
  private heading(): void {
    this.take('type', /^(?:METAR|SPECI|TAF)$/);
    for (const word of HEAD_WORDS) {
      this.take(word, new RegExp(`^${word}$`));
    }
    this.take('station', /^[A-Z][A-Z\d]{3}$/);
    this.take('time', /^\d+Z?$/);
    if (this.type === 'TAF') {
      this.take('valid', /^\d{4}\/\d{4}$/);
    } else {
      this.take('AUTO', /^AUTO$/);
      this.take('NIL', /^NIL$/);
    }
  }

  /** `BECMG 2422/2424`, `PROB30 TEMPO 2414/2418` or `FM250000`. */
  private change(token: Token): void {
    this.row += 1;
    const isFrom = token.text.startsWith('FM');
    const second = this.peek(1);
    const both = token.text.startsWith('PROB') && second?.text === 'TEMPO';
    this.next += both ? 2 : 1;
    if (isFrom) {
      const split = token.start + 2;
      this.add(this.path('kind'), { ...token, end: split });
      if (token.end > split) {
        this.add(this.path('period'), { ...token, start: split });
      }
      return;
    }
    this.add(this.path('kind'), token, both ? second : token);
    this.take(this.path('period'), /^\d{4}\/\d{4}$/);
  }

  /** The remarks take all groups to the end; `RMK` is not part of the value. */
  private remarks(lead: Token): void {
    const words = this.tokens.slice(this.next + 1);
    this.next = this.tokens.length;
    const from = words[0] ?? { ...lead, start: lead.end };
    this.add('rmk', from, words.at(-1), lead.start);
  }

  /** The trend takes all groups up to the remarks. */
  private trend(from: Token): void {
    const words = this.tokens.slice(this.next);
    const end = words.findIndex((word) => word.text === 'RMK');
    const count = end < 0 ? words.length : end;
    this.add('trend', from, words[count - 1]);
    this.next += count;
  }

  /** Words that start a longer field; false when the group is not one. */
  private phrase(token: Token): boolean {
    if (this.type === 'TAF') {
      const isChange = CHANGE.test(token.text);
      if (isChange) {
        this.change(token);
      }
      return isChange;
    }
    if (token.text === 'RMK') {
      this.remarks(token);
    } else if (/^(?:NOSIG|BECMG|TEMPO)$/.test(token.text) || token.pin === 'trend') {
      this.trend(token);
    } else if (token.text === 'WS') {
      const count = this.peek(1)?.text === 'ALL' ? 3 : 2;
      const words = this.tokens.slice(this.next, this.next + count);
      this.add('shear', token, words.at(-1));
      this.next += words.length;
    } else {
      return false;
    }
    return true;
  }

  /** Whether a group goes with the field before it, like `080V120`. */
  private joins(token: Token): boolean {
    const last = this.fields.at(-1);
    const isNext = last && last.end === this.peek(-2)?.end;
    if (!isNext || !continues(pathOf(last.id).name, token.text)) {
      return false;
    }
    last.end = token.end;
    last.groupEnd = token.end;
    return true;
  }

  /** Name of the field for a group, or null when this report has none. */
  private nameOf(token: Token): string | null {
    const isTaken = (one: string) =>
      this.fields.some((field) => field.id === this.path(one));
    const name = fieldNameOf(token.text, isTaken);
    const isForeign = this.type === 'TAF' && !TAF_FIELDS.has(name ?? '');
    return isForeign ? null : name;
  }

  /** Put one group in its field, or with the groups that have none. */
  private group(token: Token): void {
    this.next += 1;
    if (token.pin) {
      this.add(token.pin, token);
      return;
    }
    if (this.joins(token)) {
      return;
    }
    const name = this.nameOf(token);
    if (name) {
      const id = this.path(name);
      this.add(name in REPEAT_LIMIT ? this.nextOf(id) : id, token);
      return;
    }
    const { start, end, text } = token;
    this.other.push({ id: '', start, end, text, groupStart: start, groupEnd: end });
  }

  /** Next free place of a group that can repeat. */
  private nextOf(id: string): string {
    const isUsed = (path: string) =>
      this.reserved.has(path) || this.fields.some((field) => field.id === path);
    let index = 0;
    while (isUsed(`${id}#${index}`)) {
      index += 1;
    }
    return `${id}#${index}`;
  }

  /** Read the report. */
  read(): void {
    this.heading();
    for (let token = this.peek(); token; token = this.peek()) {
      if (token.pin?.endsWith('.kind')) {
        this.change(token);
      } else if ((token.pin && token.pin !== 'trend') || !this.phrase(token)) {
        this.group(token);
      }
    }
  }
}

/**
 * Read a METAR, SPECI or TAF as fields.
 * @param type - Report type
 * @param tac - Report text
 * @param pins - Places that stay in their field
 * @example
 * // readLine('METAR', 'METAR TTPP 241200Z 10012KT=', []).fields.length; // 4
 */
export function readLine(type: LineReportType, tac: string, pins: TacPin[]): TacForm {
  const isEmpty = (pin: TacPin) => tac.slice(pin.start, pin.end).trim() === '';
  const reserved = new Set(pins.filter(isEmpty).map((pin) => pin.id));
  const reader = new Reader(type, tokensOf(tac, pins), reserved);
  reader.read();
  const withText = (field: TacField) => ({
    ...field,
    text: tac.slice(field.start, field.end),
  });
  return {
    tac,
    fields: reader.fields.map(withText),
    other: reader.other.map(withText),
  };
}
