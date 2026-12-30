/**
 * Split a TAC report into groups with a list of rules. Text without a rule
 * keeps the words of the decoder.
 * [Corpus: fr FR-108]
 */
import type { DecodedGroup } from '@/models/workReport';
import { WORK_COPY } from '../workPagesCopy';
import type { BreakdownGroup, Found, XmlSlice } from './types';
import { XmlRegion, part } from './xmlRegion';

/**
 * What the rules know while they read a report.
 * @example
 * // const context = newContext(xml);
 */
export interface RuleContext {
  file: XmlRegion;
  /** Part of the file that holds the current groups. */
  scope: XmlRegion;
  level: 0 | 1;
  /** Things already read, such as the station. */
  seen: Set<string>;
  /** Runway or forecast blocks read so far. */
  blocks: number;
  /** Change groups read so far. */
  changes: number;
  /** Forecast blocks by hour label, such as `+6`. */
  hours: Map<string, XmlRegion>;
}

/**
 * One rule: a pattern at the current position and what it means.
 * @example
 * // const rule = { find: /NIL/, read: () => ({ words: 'Report missing', parts: [] }) };
 */
export interface Rule {
  find: RegExp;
  /** Null when the text is not this group after all. */
  read: (match: string[], context: RuleContext) => Found | null;
}

/**
 * Context at the start of a report.
 * @example
 * // newContext('<iwxxm:METAR/>', 'iwxxm:observation');
 */
export function newContext(xml: string, scope?: string): RuleContext {
  const file = new XmlRegion(xml);
  return {
    file,
    scope: scope ? file.block(scope) : file,
    level: 0,
    seen: new Set(),
    blocks: 0,
    changes: 0,
    hours: new Map(),
  };
}

/**
 * One group. A note shows the first time only, and not inside a change group.
 * @example
 * // toGroup('NIL', { words: 'Report missing', parts: [] }, context);
 */
export function toGroup(
  tac: string,
  found: Found,
  context: RuleContext,
  label = '',
): BreakdownGroup {
  const level = found.level ?? context.level;
  const note = level === 0 && found.note ? found.note : '';
  const fresh = note !== '' && !context.seen.has(note);
  context.seen.add(note);
  return {
    tac: label ? `${label}: ${tac}` : tac,
    label,
    value: tac,
    words: found.words,
    note: fresh ? note : '',
    level,
    parts: found.parts,
  };
}

/** Pattern that must match a whole group at one position. */
const atPosition = (find: RegExp) => new RegExp(`(?:${find.source})(?=[\\s=]|$)`, 'y');

/** The element the decoder names: whole when it is short, else its first tag. */
function decodedElement(context: RuleContext, name: string | null): XmlSlice | null {
  if (!name) {
    return null;
  }
  return (
    context.scope.take(new RegExp(`<\\w+:${name}(?: [^>]*)?>[^<]*</\\w+:${name}>`)) ??
    context.scope.take(new RegExp(`<\\w+:${name}(?: [^>]*)?>`))
  );
}

/** What the decoder says about text without a rule. */
function decoderFound(
  text: string,
  group: DecodedGroup | undefined,
  context: RuleContext,
): Found {
  const words = group?.words ?? WORK_COPY.notDecoded;
  return {
    words,
    parts: [part(text, words, decodedElement(context, group?.element ?? null))],
  };
}

/**
 * Groups of a report.
 * @param tac - Report text
 * @param rules - Rules, first match wins
 * @param decoded - Groups of the decoder
 * @param context - Where the rules look in the file
 * @example
 * // segment('METAR TTPP 241200Z=', METAR_RULES, [], newContext(xml));
 */
export function segment(
  tac: string,
  rules: Rule[],
  decoded: DecodedGroup[],
  context: RuleContext,
): BreakdownGroup[] {
  const compiled = rules.map((rule) => ({ rule, pattern: atPosition(rule.find) }));
  const groups: BreakdownGroup[] = [];
  const oneLine = (text: string) => text.trim().replace(/\s+/g, ' ');
  let open: { start: number; group: DecodedGroup | undefined } | null = null;
  const closeOpen = (end: number) => {
    if (open) {
      const text = oneLine(tac.slice(open.start, end));
      groups.push(toGroup(text, decoderFound(text, open.group, context), context));
      open = null;
    }
  };
  const readRule = (at: number): number => {
    for (const { rule, pattern } of compiled) {
      pattern.lastIndex = at;
      const match = pattern.exec(tac);
      const found = match ? rule.read(match, context) : null;
      if (match && found) {
        closeOpen(at);
        groups.push(toGroup(oneLine(match[0]), found, context));
        return pattern.lastIndex;
      }
    }
    return at;
  };
  let at = 0;
  while (at < tac.length) {
    if (/\s/.test(tac.charAt(at))) {
      at += 1;
      continue;
    }
    const next = readRule(at);
    if (next > at) {
      at = next;
      continue;
    }
    const here = at;
    const group = decoded.find((item) => item.start <= here && item.end > here);
    if (!open || open.group !== group) {
      closeOpen(at);
      open = { start: at, group };
    }
    at += (/^(?:=|[^\s=]+)/.exec(tac.slice(at)) as RegExpExecArray)[0].length;
  }
  closeOpen(tac.length);
  return groups;
}
