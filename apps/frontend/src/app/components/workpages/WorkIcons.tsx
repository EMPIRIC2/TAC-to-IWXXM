/**
 * Line icons drawn in the design canvas (24px grid, stroke icons).
 * [Corpus: ui-style §Icons]
 */

/** Props shared by the icons. */
interface IconProps {
  size?: number;
  strokeWidth?: number;
  className?: string;
}

/** Path of each icon, as the design draws it. */
const PATHS = {
  chevron: 'M6 9l6 6 6-6',
  next: 'M9 5l7 7-7 7',
  previous: 'M15 5l-7 7 7 7',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12l5 5L20 7',
  alert: 'M12 8v5M12 16.5v.5M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
  warning: 'M12 3L2 20h20L12 3zM12 10v4M12 17v.5',
  options: 'M4 6h16M4 12h10M4 18h6',
} as const;

/**
 * Icon names.
 * @example
 * const name = 'check';
 */
export type WorkIconName = keyof typeof PATHS;

/**
 * One design icon; decorative (hidden from screen readers).
 * @param props.name - Icon
 * @param props.size - Pixel size
 * @param props.strokeWidth - Stroke width
 * @param props.className - Extra class
 * @example
 * // <WorkIcon name="check" />
 */
export function WorkIcon({
  name,
  size = 16,
  strokeWidth = 2,
  className,
}: IconProps & { name: WorkIconName }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      aria-hidden="true"
      className={className}
      style={{ flexShrink: 0 }}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

/**
 * Accordion chevron; turns when its button is expanded.
 * @example
 * // <Chevron />
 */
export function Chevron() {
  return <WorkIcon name="chevron" className="wp-chev" />;
}
