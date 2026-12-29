/**
 * Advisories: one group per labelled line.
 * [Corpus: fr FR-108] [Corpus: domain]
 */
import type { DecodedGroup } from '@/models/workReport';
import { WORK_COPY } from '../workPagesCopy';
import type { LineRule } from './advisoryLine';
import { REMARKS_LINE } from './advisoryLine';
import { ASH_LINES, NOTICE_LINES } from './advisoryAsh';
import { CYCLONE_LINES, SPACE_WEATHER_LINES } from './advisoryOther';
import { sideWords, stampOf, stampSlice } from './advisoryParts';
import { coordinatePairs, pairOf, positionWords } from './position';
import type { RuleContext } from './segment';
import { segment, toGroup } from './segment';
import { COMMON_RULES, NOTES } from './sharedRules';
import { clock, dayMonth, nameCase } from './terms';
import type { BreakdownGroup, Found, XmlSlice } from './types';
import { anyLeaf, part } from './xmlRegion';

const ISSUED: LineRule = {
  label: /DTG/,
  read: (value, { file }) => {
    const stamp = stampOf(value);
    if (!stamp?.date) {
      return null;
    }
    const { date, day, time } = stamp;
    const issue = file.block('iwxxm:issueTime');
    const words = `${dayMonth(date)} ${date.slice(0, 4)}`;
    const written = `${date.slice(0, 4)}-${date.slice(4, 6)}-${day}`;
    return {
      words: `Issued ${words}, ${clock(time)} UTC`,
      parts: [
        part(date, words, issue.take(new RegExp(written))),
        part(
          `${time}Z`,
          `${clock(time)} UTC`,
          issue.take(new RegExp(`${clock(time)}:00`)),
        ),
      ],
    };
  },
};

const CENTRES: Record<string, [string, string]> = {
  VAAC: ['Volcanic Ash Advisory Centre', 'Issuing centre'],
  TCAC: ['Tropical Cyclone Advisory Centre', 'Tropical cyclone advisory centre'],
  SWXC: ['Space Weather Centre', 'Issuing centre'],
};

const CENTRE: LineRule = {
  label: /VAAC|TCAC|SWXC/,
  read: (value, { file }, label) => {
    const [name, meaning] = CENTRES[label]!;
    const isCode = /^[A-Z]{4}$/.test(value) && label === 'TCAC';
    return {
      words: isCode ? `Issued by centre ${value}` : `${nameCase(value)} ${name}`,
      parts: [part(value, meaning, file.take(anyLeaf(value)))],
    };
  },
};

/** One number of a pair in the file. */
function half(xml: string, pair: XmlSlice | null, index: 0 | 1): XmlSlice | null {
  if (!pair) {
    return null;
  }
  const [first] = xml.slice(pair.start, pair.end).split(/\s+/);
  const length = String(first).length;
  return index === 0
    ? { start: pair.start, end: pair.start + length }
    : { start: pair.start + length + 1, end: pair.end };
}

const POSITION: LineRule = {
  label: /PSN/,
  read: (value, { file }) => {
    const match = /^([NS]\d{4}) ([EW]\d{5})$/.exec(value);
    if (!match) {
      return null;
    }
    const [, lat, lon] = match as unknown as [string, string, string];
    const pair = pairOf(file.xml, coordinatePairs(file, 'gml:pos'), value);
    return {
      words: positionWords(value),
      note: NOTES.position,
      parts: [
        part(lat, sideWords(lat), half(file.xml, pair, 0)),
        part(lon, sideWords(lon), half(file.xml, pair, 1)),
      ],
    };
  },
};

/** Rule for a `2024/4` number. */
function numberLine(label: RegExp, verb: string, meaning: string): LineRule {
  return {
    label,
    read: (value, { file }) => {
      const [year, number] = value.split('/');
      return {
        words: number ? `${verb} ${number} of ${year}` : `${verb} ${value}`,
        parts: [part(value, meaning, file.take(anyLeaf(value)))],
      };
    },
  };
}

const NEXT_NAMES: Record<string, string> = {
  ADVISORY: 'advisory',
  MSG: 'message',
  NOTICE: 'notice',
};

const NEXT: LineRule = {
  label: /NXT (?:ADVISORY|MSG|NOTICE)/,
  read: (value, { file }, label) => {
    const name = NEXT_NAMES[label.replace('NXT ', '')]!;
    const stamp = stampOf(value);
    if (!stamp?.date) {
      return {
        words: `Next ${name}: ${value}`,
        parts: [part(value, 'Next issue', file.take(anyLeaf(value)))],
      };
    }
    const block = file.block('iwxxm:nextAdvisoryTime');
    return {
      words: `Next ${name} ${dayMonth(stamp.date)}, ${clock(stamp.time)} UTC`,
      parts: [
        part(
          value,
          'Next issue time',
          stampSlice(block, stamp) ?? file.take(anyLeaf(value)),
        ),
      ],
    };
  },
};

const SHARED_LINES: LineRule[] = [
  ISSUED,
  CENTRE,
  POSITION,
  numberLine(/ADVISORY NR/, 'Advisory', 'Advisory number'),
  numberLine(/NOTICE NR/, 'Notice', 'Notice number'),
  numberLine(/NR RPLC/, 'Replaces advisory', 'Replaced advisory number'),
  REMARKS_LINE,
  NEXT,
];

const PRODUCT_LINES: Record<string, LineRule[]> = {
  VAA: ASH_LINES,
  TCA: CYCLONE_LINES,
  SWXA: SPACE_WEATHER_LINES,
  VONA: [...ASH_LINES, ...NOTICE_LINES],
};

/** Label of a line: capitals, spaces and hours before a colon. */
const LINE = /^[ \t]*([A-Z][A-Z ]*(?:\+\d+ HR)?)[ \t]*:[ \t]*/gm;

/** A line without a rule for its label or its value. */
function otherLine(
  value: string,
  context: RuleContext,
  group: DecodedGroup | undefined,
): Found {
  const words = group?.words ?? WORK_COPY.notDecoded;
  const slice = value ? context.file.take(anyLeaf(value)) : null;
  return { words, parts: [part(value, words, slice)] };
}

/** One line of text without repeated white space and without the end sign. */
const clean = (text: string) => text.replace(/\s+/g, ' ').trim().replace(/\s*=$/, '');

/**
 * Groups of an advisory.
 * @param tac - Report text
 * @param product - VAA, TCA, SWXA or VONA
 * @param decoded - Groups of the decoder
 * @param context - Where the rules look in the file
 * @example
 * // advisoryGroups('DTG: 20240923/0130Z', 'VAA', [], newContext(xml));
 */
export function advisoryGroups(
  tac: string,
  product: string,
  decoded: DecodedGroup[],
  context: RuleContext,
): BreakdownGroup[] {
  const lines = Array.from(tac.matchAll(LINE));
  const rules = [...SHARED_LINES, ...(PRODUCT_LINES[product] as LineRule[])];
  const first = lines[0]?.index ?? tac.length;
  const title = /(?:VA|TC|SWX) ADVISORY|VONA/;
  const before = tac.slice(0, first).replace(title, '');
  const groups = segment(before, COMMON_RULES, decoded, context);
  lines.forEach((line, index) => {
    const label = String(line[1]).trim();
    const start = line.index + line[0].length;
    const value = clean(tac.slice(start, lines[index + 1]?.index ?? tac.length));
    const rule = rules.find((item) =>
      new RegExp(`^(?:${item.label.source})$`).test(label),
    );
    const group = decoded.find((item) => item.end > start);
    const found = rule?.read(value, context, label) ?? otherLine(value, context, group);
    groups.push(toGroup(value, found, context, label));
  });
  return groups;
}
