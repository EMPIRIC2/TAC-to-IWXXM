/**
 * Parts that the form and Guided share: the report as groups, the unit
 * buttons, Undo, and the line that says why there are no marks.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109 FR-111]
 */
import { inputId } from '@/hooks/useTacForm';
import { FORM_COPY, UNIT_WORDS, unitLabel } from '@/utils/convertFormCopy';
import { setUnit, undo, UNDO_TARGET, unitsOf } from '@/utils/tacForm/actions';
import type { TacField } from '@/utils/tacForm/types';
import { pathOf } from '@/utils/tacForm/types';
import type { UnitField } from '@/utils/tacForm/units';
import { groupStatus, infoOf, isFixedWord, spanOf, type FormView } from './formView';

/** Groups in text order; `FM` and its time are one group. */
function groupsOf(view: FormView): TacField[] {
  const { form } = view.control;
  const all = [...form.fields, ...form.other].sort((a, b) => a.start - b.start);
  return all.filter((field, index) => {
    const next = all[index + 1];
    return !(next && next.start === field.end && next.id.endsWith('.period'));
  });
}

/** One group of the report. */
function Group({ view, field }: { view: FormView; field: TacField }) {
  const { control } = view;
  const { name } = pathOf(field.id);
  const { start, end } = spanOf(control.form, field);
  const text = control.state.tac.slice(start, end).trim();
  const isError = groupStatus(view, field)?.level === 'error';
  const classes = ['tf-group', 'wp-mono', isError ? 'tf-group--error' : ''].join(' ');
  if (isFixedWord(name)) {
    return <span className={classes}>{text}</span>;
  }
  return (
    <button
      type="button"
      className={classes}
      aria-pressed={control.focus === field.id}
      onClick={() => control.go(field.id)}
    >
      {text}
    </button>
  );
}

/**
 * Report being built, one button for each group.
 * @example
 * // <Groups view={view} />
 */
export function Groups({ view }: { view: FormView }) {
  return (
    <div role="group" aria-label={FORM_COPY.stripLabel} className="tf-groups">
      {groupsOf(view).map((field) => (
        <Group key={field.start} view={view} field={field} />
      ))}
    </div>
  );
}

/**
 * The two unit buttons of a field.
 * @example
 * // <Units view={view} id="wind" name="wind" />
 */
export function Units({
  view,
  id,
  name,
}: {
  view: FormView;
  id: string;
  name: UnitField;
}) {
  const { control } = view;
  const now = unitsOf(control.state)[name];
  return (
    <span role="group" aria-label={unitLabel(infoOf(name).label)} className="tf-units">
      {UNIT_WORDS[name].map(([unit, words]) => (
        <button
          key={unit}
          type="button"
          className="wp-seg tf-unit"
          aria-pressed={unit === now}
          onClick={() => {
            control.act((state) => (unit === now ? state : setUnit(state, name, unit)));
            control.go(id);
          }}
        >
          {words}
        </button>
      ))}
    </span>
  );
}

/**
 * Undo of the last removal, while the report is as it left it.
 * @example
 * // <UndoBar view={view} />
 */
export function UndoBar({ view }: { view: FormView }) {
  const { undo: step, tac } = view.control.state;
  if (!step?.label || step.after !== tac) {
    return null;
  }
  return (
    <>
      <span role="status" className="tf-undo">
        {step.label}
      </span>
      <button
        id={inputId(UNDO_TARGET)}
        type="button"
        className="tf-chip tf-chip--strong"
        onClick={() => view.control.act(undo)}
      >
        {FORM_COPY.undo}
      </button>
    </>
  );
}

/**
 * Why there are no marks: no connection, or checks that did not run.
 * @example
 * // <CheckProblem view={view} />
 */
export function CheckProblem({ view }: { view: FormView }) {
  const { problem } = view.checks;
  return problem ? (
    <p role="status" className="tf-problem">
      {problem === 'offline' ? FORM_COPY.offline : FORM_COPY.checksFailed}
    </p>
  ) : null;
}
