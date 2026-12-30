/**
 * Heights of a hazard: flight levels, feet, metres and the surface.
 * [Corpus: fr FR-108]
 */
import type { Found } from './types';
import type { Rule } from './segment';
import type { XmlRegion } from './xmlRegion';
import { leaf, leafNumber, part } from './xmlRegion';
import { capital, grouped } from './terms';

/** Pattern of one height, without capture groups. */
export const HEIGHT = '(?:SFC|FL\\d{3}|\\d{3,5}(?:FT|M)?)';

const UNITS: Record<string, string> = { FT: 'ft', M: 'm' };

/**
 * Height in words: `FL250` gives `flight level 250`.
 * @example
 * // heightWords('FL250'); // 'flight level 250'
 */
export function heightWords(height: string, unit = ''): string {
  if (height === 'SFC') {
    return 'the surface';
  }
  if (height.startsWith('FL')) {
    return `flight level ${Number(height.slice(2))}`;
  }
  const value = grouped(Number.parseInt(height, 10));
  return `${value} ${UNITS[height.replace(/\d/g, '') || unit] ?? ''}`.trim();
}

/**
 * The limit in the file with this height.
 * @example
 * // limitSlice(region, 'aixm:upperLimit', 'FL430');
 */
export function limitSlice(
  region: XmlRegion,
  element: 'aixm:lowerLimit' | 'aixm:upperLimit',
  height: string,
) {
  return region.take(
    height === 'SFC'
      ? leaf(element, 'GND')
      : leafNumber(element, Number(height.replace(/\D/g, ''))),
  );
}

/** Both limits of a layer: `FL250/370`. */
const LAYER: Rule = {
  find: new RegExp(`(${HEIGHT})/(${HEIGHT})`),
  read: ([, low, high], { scope }): Found => {
    const [from, to] = [String(low), String(high)];
    const surface = from === 'SFC';
    // The second value takes the kind of the first one: FL250/370.
    const isLevel = from.startsWith('FL');
    const upper = heightWords(to);
    return {
      words: `From ${heightWords(from, to.replace(/\d/g, ''))} to ${isLevel ? Number(to.replace('FL', '')) : upper}`,
      parts: [
        part(
          from,
          surface ? 'From the surface' : 'Bottom',
          limitSlice(scope, 'aixm:lowerLimit', from),
        ),
        part(
          to,
          surface ? `Up to ${upper}` : 'Top',
          limitSlice(scope, 'aixm:upperLimit', to),
        ),
      ],
    };
  },
};

const TOP: Rule = {
  find: new RegExp(`TOP\\s+(ABV\\s+)?(${HEIGHT})`),
  read: ([, above, height], { scope }) => {
    const words = heightWords(String(height));
    const slice = limitSlice(scope, 'aixm:upperLimit', String(height));
    const more = above ? 'above ' : '';
    return {
      words: `Cloud tops ${above ? 'above' : 'at'} ${words}`,
      parts: [
        part(
          above ? 'TOP ABV' : 'TOP',
          above ? 'Upper limit is higher' : 'Upper limit',
          above
            ? scope.take(/<aixm:maximumLimit [^>]*\/>/)
            : scope.block('aixm:upperLimit').take(/<aixm:upperLimit [^>]*>/),
        ),
        part(String(height), capital(`${more}${words}`), slice),
      ],
    };
  },
};

const ONE_LEVEL: Rule = {
  find: /(?:(ABV|BLW)\s+)?(FL\d{3})/,
  read: ([text, side, height], { scope }) => {
    const names: Record<string, string> = { ABV: 'Above', BLW: 'Below' };
    const words = `${side ? names[side] : 'At'} ${heightWords(String(height))}`;
    return {
      words,
      parts: [
        part(
          String(text),
          words,
          limitSlice(scope, 'aixm:upperLimit', String(height)) ??
            limitSlice(scope, 'aixm:lowerLimit', String(height)),
        ),
      ],
    };
  },
};

/** Height rules, in the order they are tried. */
export const HEIGHT_RULES: Rule[] = [LAYER, TOP, ONE_LEVEL];
