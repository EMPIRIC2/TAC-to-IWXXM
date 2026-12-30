/**
 * One field of the report form: label, input, and the words or the mark that
 * the service gives.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import { ChoiceField } from '../../workpages/ChoiceField';
import { inputId } from '@/hooks/useTacForm';
import { CHANGE_WORDS, FORM_COPY, removeLabel } from '@/utils/convertFormCopy';
import { changeKind, dropField, leaveField, typeValue } from '@/utils/tacForm/actions';
import { CHANGE_KINDS } from '@/utils/tacForm/changes';
import { dropKind } from '@/utils/tacForm/layout';
import type { FieldStatus } from '@/utils/tacForm/status';
import type { TacField } from '@/utils/tacForm/types';
import { fieldOf, pathOf } from '@/utils/tacForm/types';
import {
  boxCount,
  groupStatus,
  labelOf,
  sampleOf,
  wasOf,
  type FormView,
} from './formView';

const MARKS = { error: '✕ ', warning: '! ', ok: '' } as const;
const KIND_CHOICES = CHANGE_KINDS.map((code) => ({
  code,
  words: CHANGE_WORDS[code] as string,
}));

/** Words below a field. */
function FieldWords({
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

/** Class of a field for its mark and focus. */
function fieldClass(
  level: FieldStatus['level'] | undefined,
  isChosen: boolean,
): string {
  const mark = level === 'error' || level === 'warning' ? `tf-field--${level}` : '';
  return ['tf-field', mark, isChosen ? 'tf-field--chosen' : '']
    .filter(Boolean)
    .join(' ');
}

/**
 * Kind of a change group: a value list that also takes a typed value.
 * @example
 * // <KindField view={view} row={0} />
 */
function KindField({ view, id }: { view: FormView; id: string }) {
  const { control } = view;
  const row = pathOf(id).row as number;
  const field = fieldOf(control.form, id) as TacField;
  const status = groupStatus(view, field);
  const wordsId = `${inputId(id)}-words`;
  return (
    <div className={fieldClass(status?.level, control.focus === id)}>
      <label className="wp-lbl" htmlFor={inputId(id)}>
        {FORM_COPY.change}
      </label>
      <ChoiceField
        id={inputId(id)}
        label={FORM_COPY.change}
        value={field.text}
        choices={KIND_CHOICES}
        describedBy={wordsId}
        invalid={status?.level === 'error'}
        onFocus={() => control.onFocus(id)}
        onCommit={(kind) => control.act((state) => changeKind(state, row, kind))}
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
        value={field?.text ?? ''}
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
      {line.map((id) =>
        pathOf(id).name === 'kind' ? (
          <KindField key={id} view={view} id={id} />
        ) : (
          <GroupField
            key={id}
            view={view}
            id={id}
            label={labels[id] ?? labelOf(id, boxCount(view, id))}
          />
        ),
      )}
    </div>
  ));
}
