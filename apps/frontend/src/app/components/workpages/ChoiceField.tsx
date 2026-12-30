/**
 * Text field with a list of values. The operator picks a listed value or
 * types another one; a typed value is kept.
 * [Corpus: ui-style §Controls] [Corpus: fr FR-109]
 */
import { useId, useState, type KeyboardEvent } from 'react';

import { FORM_COPY } from '@/utils/convertFormCopy';

/**
 * One value of the list, with its plain words.
 * @example
 * const choice = { code: 'SEV TURB', words: 'Severe turbulence' };
 */
export interface Choice {
  code: string;
  words: string;
}

/**
 * Props for {@link ChoiceField}.
 * @example
 * // <ChoiceField id="hazard" label="Hazard" value="" choices={[]} onCommit={save} />
 */
export interface ChoiceFieldProps {
  id: string;
  label: string;
  value: string;
  choices: readonly Choice[];
  /** Id of the words below the field. */
  describedBy?: string;
  invalid?: boolean;
  /** Runs when a value is picked, on Enter, and when the field loses focus. */
  onCommit: (value: string) => void;
  onFocus?: () => void;
}

/** Values that contain the typed text, then the typed text itself. */
function matching(choices: readonly Choice[], typed: string | null): Choice[] {
  const text = (typed ?? '').trim().toUpperCase();
  if (text === '') {
    return [...choices];
  }
  const found = choices.filter(
    (choice) => choice.code.includes(text) || choice.words.toUpperCase().includes(text),
  );
  return choices.some((choice) => choice.code === text)
    ? found
    : [...found, { code: text, words: FORM_COPY.useAsTyped }];
}

/** Next marked row for an arrow key, from the last row back to the first. */
function step(active: number, count: number, key: string): number {
  if (key === 'ArrowDown') {
    return (active + 1) % count;
  }
  return active <= 0 ? count - 1 : active - 1;
}

/** Class of one row; the typed text looks different from the official values. */
function rowClass(row: Choice): string {
  return row.words === FORM_COPY.useAsTyped
    ? 'wp-choice__row wp-choice__row--typed'
    : 'wp-choice__row';
}

/**
 * Field with a value list that also takes a typed value.
 * @example
 * // <ChoiceField id="hazard" label="Hazard" value="SEV TURB" … />
 */
export function ChoiceField(props: ChoiceFieldProps) {
  const { id, value } = props;
  const listId = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const rows = matching(props.choices, typed);

  const close = () => {
    setTyped(null);
    setIsOpen(false);
    setActive(-1);
  };
  const commit = (next: string) => {
    close();
    const clean = next.trim().toUpperCase().replace(/\s+/g, ' ');
    if (clean !== value) {
      props.onCommit(clean);
    }
  };
  const move = (event: KeyboardEvent) => {
    event.preventDefault();
    setIsOpen(true);
    setActive(step(isOpen ? active : -1, rows.length, event.key));
  };
  const keys: Record<string, (event: KeyboardEvent) => void> = {
    ArrowDown: move,
    ArrowUp: move,
    Enter: (event) => {
      if (isOpen) {
        event.preventDefault();
        event.stopPropagation();
        commit(rows[active]?.code ?? typed ?? value);
      }
    },
    Escape: (event) => {
      if (isOpen) {
        event.stopPropagation();
        close();
      }
    },
  };

  return (
    <div className="wp-choice">
      <input
        id={id}
        data-tac-field
        className="wp-in wp-choice__input wp-mono"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={isOpen}
        aria-controls={listId}
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        aria-describedby={props.describedBy}
        aria-invalid={props.invalid}
        autoComplete="off"
        spellCheck={false}
        value={typed ?? value}
        onFocus={props.onFocus}
        onMouseDown={() => setIsOpen(true)}
        onChange={(event) => {
          setTyped(event.target.value.toUpperCase());
          setIsOpen(true);
          setActive(-1);
        }}
        onKeyDown={(event) => keys[event.key]?.(event)}
        onBlur={() => commit(typed ?? value)}
      />
      <ul
        id={listId}
        className="wp-choice__list wp-panel"
        role="listbox"
        aria-label={props.label}
        hidden={!isOpen}
      >
        {(isOpen ? rows : []).map((row, index) => (
          <li
            key={row.code}
            id={`${listId}-${index}`}
            role="option"
            aria-selected={index === active}
            className={rowClass(row)}
            // Before the field loses focus.
            onMouseDown={(event) => {
              event.preventDefault();
              commit(row.code);
            }}
          >
            <span className="wp-mono wp-choice__code">{row.code}</span>
            <span className="wp-choice__words">{row.words}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
