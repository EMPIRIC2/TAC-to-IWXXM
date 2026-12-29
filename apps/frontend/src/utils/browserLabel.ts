/**
 * Browser name for "This device" on Profile. [Corpus: fr FR-098]
 */

/**
 * Browser family and major version from the user agent, such as "Chrome 131".
 *
 * @param userAgent - User agent string
 * @returns Family and major version, or null when unknown
 * @example
 * const _ = true;
 */
export function browserLabel(userAgent: string): string | null {
  const patterns: [string, RegExp][] = [
    ['Edge', /Edg\/(\d+)/],
    ['Firefox', /Firefox\/(\d+)/],
    ['Chrome', /Chrome\/(\d+)/],
    ['Safari', /Version\/(\d+)[^ ]* Safari/],
  ];
  for (const [family, pattern] of patterns) {
    const match = pattern.exec(userAgent);
    if (match) {
      return `${family} ${match[1]!.slice(0, 4)}`;
    }
  }
  return null;
}
