/**
 * Line icons drawn in the Beta page designs (24px grid, 2px stroke).
 * Every icon is hidden from screen readers; the control next to it names it.
 * [Corpus: ui-style §Icons]
 */

/**
 * Props for the icons.
 * @example
 * const _ = true;
 */
export interface BetaIconProps {
  /** Width and height in px. */
  size?: number;
  /** Extra class names. */
  className?: string;
}

/**
 * Down chevron that turns when its section opens.
 *
 * @param props.className - Extra class names
 * @example
 * const _ = true;
 */
export function Chevron({ className }: BetaIconProps) {
  return (
    <svg
      className={`bp-chev${className ? ` ${className}` : ''}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      aria-hidden="true"
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

/**
 * Close cross.
 *
 * @param props.size - Size in px
 * @example
 * const _ = true;
 */
export function CloseIcon({ size = 18 }: BetaIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      aria-hidden="true"
    >
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

/**
 * Funnel for the Filters button.
 *
 * @param props.size - Size in px
 * @example
 * const _ = true;
 */
export function FilterIcon({ size = 14 }: BetaIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      aria-hidden="true"
    >
      <path d="M3 5h18l-7 8v6l-4 2v-8z" />
    </svg>
  );
}

/**
 * Arrow out of a box for links that open in a new tab.
 *
 * @param props.size - Size in px
 * @example
 * const _ = true;
 */
export function ExternalIcon({ size = 14 }: BetaIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6" />
    </svg>
  );
}

/**
 * Padlock for pages that need sign-in.
 *
 * @param props.size - Size in px
 * @example
 * const _ = true;
 */
export function LockIcon({ size = 28 }: BetaIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3" />
    </svg>
  );
}

/**
 * Tick for a done state.
 *
 * @param props.size - Size in px
 * @example
 * const _ = true;
 */
export function TickIcon({ size = 22 }: BetaIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <path d="M5 12l5 5L20 7" />
    </svg>
  );
}
