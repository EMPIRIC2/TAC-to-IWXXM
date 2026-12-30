/**
 * One field of the report form: label, input, and the words or the mark that
 * the service gives.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import { ChoiceField, type Choice } from '../../workpages/ChoiceField';
import { inputId } from '@/hooks/useTacForm';
import { removeLabel } from '@/utils/convertFormCopy';
import { dropField, leaveField, typeValue } from '@/utils/tacForm/actions';
import { choicesOf, writeChoice } from '@/utils/tacForm/choices';
import { dropKind } from '@/utils/tacForm/layout';
import type { FieldStatus } from '@/utils/tacForm/status';
import { fieldOf } from '@/utils/tacForm/types';
import {
  boxCount,
  fieldClass,
  groupStatus,
  labelOf,
  listStatus,
  sampleOf,
  wasOf,
  type FormView,
} from './formView';

const MARKS = { error: '✕ ', warning: '! ', ok: '' } as const;

/**
 * Words below a field, with the mark of a finding.
 * @example
 * // <FieldWords id="tac-wind-words" status={null} was="" />
 */
export function FieldWords({
  id,
  status,
  was,
}: {
  id: string;
  status: FieldStatus | null;
  was: string;
}) {
  const level = status?.level ?? 'ok';
  return (
    <span id={id} className={`tf-words tf-words--${level}`} data-level={level}>
      {status ? <span aria-hidden="true">{MARKS[level]}</span> : null}
      {[status?.text, was].filter(Boolean).join(' ')}
    </span>
  );
}

/** Field with a value list that also takes a typed value. */
function ListField({
  view,
  id,
  label,
  choices,
}: {
  view: FormView;
  id: string;
  label: string;
  choices: readonly Choice[];
}) {
  const { control } = view;
  const field = fieldOf(control.form, id);
  const status = field ? listStatus(view, field, choices) : null;
  const wordsId = `${inputId(id)}-words`;
  return (
    <div className={fieldClass(status?.level, control.focus === id)}>
      <label className="wp-lbl" htmlFor={inputId(id)}>
        {label}
      </label>
      <ChoiceField
        id={inputId(id)}
        label={label}
        value={(field?.text ?? '').replace(/\s+/g, ' ')}
        choices={choices}
        describedBy={wordsId}
        invalid={status?.level === 'error'}
        onFocus={() => control.onFocus(id)}
        onCommit={(value) => control.act((state) => writeChoice(state, id, value))}
      />
      <FieldWords id={wordsId} status={status} was="" />
    </div>
  );
}

/** Text field of one group. */
function GroupField({
  view,
  id,
  label,
}: {
  view: FormView;
  id: string;
  label: string;
}) {
  const { control } = view;
  const field = fieldOf(control.form, id);
  const status = field ? groupStatus(view, field) : null;
  const wordsId = `${inputId(id)}-words`;
  const canRemove = dropKind(control.state.type, control.form, id) === 'remove';
  const remove = removeLabel(label);
  return (
    <div className={fieldClass(status?.level, control.focus === id)}>
      <label className="wp-lbl" htmlFor={inputId(id)}>
        {label}
      </label>
      <input
        id={inputId(id)}
        data-tac-field
        className={`wp-in wp-mono tf-input ${canRemove ? 'tf-input--remove' : ''}`}
        value={(field?.text ?? '').replace(/\s+/g, ' ')}
        placeholder={sampleOf(view, id)}
        autoComplete="off"
        spellCheck={false}
        aria-invalid={status?.level === 'error'}
        aria-describedby={wordsId}
        onChange={(event) => {
          const { value } = event.target;
          control.act((state) => typeValue(state, id, value));
        }}
        onFocus={() => control.onFocus(id)}
        onBlur={() => control.act((state) => leaveField(state, id))}
      />
      {canRemove ? (
        <button
          type="button"
          className="tf-remove"
          aria-label={remove}
          title={remove}
          onClick={() => control.act((state) => dropField(state, id))}
        >
          −
        </button>
      ) : null}
      <FieldWords id={wordsId} status={status} was={wasOf(view, id)} />
    </div>
  );
}

/**
 * One field: a value list for a group with official values, else a text field.
 * @param view - Form data
 * @param id - Field
 * @param label - Label in place of the usual one
 * @example
 * // <Field view={view} id="phen" />
 */
export function Field({
  view,
  id,
  label,
}: {
  view: FormView;
  id: string;
  label?: string | undefined;
}) {
  const name = label ?? labelOf(id, boxCount(view, id));
  const choices = choicesOf(view.control.state.type, id);
  return choices ? (
    <ListField view={view} id={id} label={name} choices={choices} />
  ) : (
    <GroupField view={view} id={id} label={name} />
  );
}

/**
 * Lines of fields.
 * @param view - Form data
 * @param lines - Field ids of each line
 * @param labels - Labels that differ from the usual ones
 * @example
 * // <FieldLines view={view} lines={[['station', 'time']]} />
 */
export function FieldLines({
  view,
  lines,
  labels = {},
}: {
  view: FormView;
  lines: string[][];
  labels?: Record<string, string>;
}) {
  return lines.map((line) => (
    <div key={line[0]} className="tf-line">
      {line.map((id) => (
        <Field key={id} view={view} id={id} label={labels[id]} />
      ))}
    </div>
  ));
}
