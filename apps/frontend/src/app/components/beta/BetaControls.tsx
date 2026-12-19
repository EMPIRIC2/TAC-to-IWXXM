/**
 * Small controls of the Beta pages: segmented buttons and status marks.
 * [Corpus: ui-style §Controls]
 */

import type { ReactNode } from 'react';

/**
 * One choice of a {@link BetaSegGroup}.
 * @example
 * const _ = true;
 */
export interface BetaSegOption<T extends string> {
  /** Value. */
  value: T;
  /** Button text. */
  label: string;
}

/**
 * Props for {@link BetaSegGroup}.
 * @example
 * const _ = true;
 */
export interface BetaSegGroupProps<T extends string> {
  /** Accessible name of the group. */
  label: string;
  /** Choices. */
  options: readonly BetaSegOption<T>[];
  /** Pressed value. */
  value: T;
  /** Pick a value. */
  onChange: (value: T) => void;
  /** Test id prefix; each button is `${prefix}-${value || 'all'}`. */
  testIdPrefix: string;
}

/**
 * Row of joined buttons where one is pressed.
 *
 * @param props.label - Accessible name of the group
 * @param props.options - Choices
 * @param props.value - Pressed value
 * @param props.onChange - Pick a value
 * @param props.testIdPrefix - Test id prefix
 * @example
 * const _ = true;
 */
export function BetaSegGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  testIdPrefix,
}: BetaSegGroupProps<T>) {
  return (
    <div role="group" aria-label={label} className="bp-segs">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className="bp-seg"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          data-testid={`${testIdPrefix}-${option.value || 'all'}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Props for {@link BetaMark}.
 * @example
 * const _ = true;
 */
export interface BetaMarkProps {
  /** Shape before the text: ✓ ✕ ▼ ▲ or none. */
  mark?: string;
  /** Text. */
  children: ReactNode;
}

/**
 * Text with a status shape that screen readers skip, so that status never
 * rests on colour alone.
 *
 * @param props.mark - Shape before the text
 * @param props.children - Text
 * @example
 * const _ = true;
 */
export function BetaMark({ mark, children }: BetaMarkProps) {
  return (
    <>
      {mark ? <span aria-hidden="true">{mark} </span> : null}
      {children}
    </>
  );
}
