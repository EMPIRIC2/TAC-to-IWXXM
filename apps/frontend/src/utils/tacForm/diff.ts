/**
 * The part of a text that changed, so places in the rest can move with it.
 * [Corpus: fr FR-109]
 */

/**
 * Place in a text.
 * @example
 * // { start: 6, end: 10 }
 */
export interface TextPlace {
  start: number;
  end: number;
}

/** Length of the text that two texts share at the start. */
function sharedStart(a: string, b: string): number {
  let count = 0;
  while (count < a.length && a[count] === b[count]) {
    count += 1;
  }
  return count;
}

/** Whether a character belongs to a group. */
function isInk(text: string, at: number): boolean {
  return /[^\s=]/.test(text.charAt(at));
}

/**
 * Move a place from an old text to a new one, or give null when its groups
 * changed.
 * @param from - Old text
 * @param to - New text
 * @returns Function that moves one place
 * @example
 * // moverOf('A B', 'A X B')({ start: 2, end: 3 }); // { start: 4, end: 5 }
 */
export function moverOf(
  from: string,
  to: string,
): (place: TextPlace) => TextPlace | null {
  const head = sharedStart(from, to);
  const reversed = (text: string) => text.slice(head).split('').reverse().join('');
  const tail = sharedStart(reversed(from), reversed(to));
  const shift = to.length - from.length;
  return ({ start, end }) => {
    const isAfter = start >= from.length - tail;
    if (end > head && !isAfter) {
      return null;
    }
    const by = end <= head ? 0 : shift;
    const isSame =
      isInk(from, start - 1) === isInk(to, start + by - 1) &&
      isInk(from, end) === isInk(to, end + by);
    return isSame ? { start: start + by, end: end + by } : null;
  };
}
