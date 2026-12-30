/**
 * Report being built, one button per group, with the help of the field in use.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import { inputId } from '@/hooks/useTacForm';
import { FORM_COPY, MORE_LABELS, UNIT_WORDS, unitLabel } from '@/utils/convertFormCopy';
import { numberLabel } from '@/utils/convertHazardCopy';
import {
  dropField,
  openField,
  setUnit,
  typeValue,
  undo,
  UNDO_TARGET,
  unitsOf,
} from '@/utils/tacForm/actions';
import { dropKind, nextBox } from '@/utils/tacForm/layout';
import type { TacField } from '@/utils/tacForm/types';
import { fieldOf, isLabelType, pathOf } from '@/utils/tacForm/types';
import { hasUnit, isMissing, type UnitField } from '@/utils/tacForm/units';
import { examplesOf, groupStatus, infoOf, spanOf, type FormView } from './formView';

/** Fields that only show a fixed word. */
const FIXED = new Set(['type', 'COR', 'AMD', 'AUTO', 'NIL', 'CB', '']);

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
  if (FIXED.has(name)) {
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

/** The two unit buttons of a field. */
function Units({ view, name }: { view: FormView; name: UnitField }) {
  const { control } = view;
  const now = unitsOf(control.state)[name];
  const id = control.focus as string;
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

/** Name of a field in its help. */
function helpTitle(view: FormView, id: string): string {
  return id === 'seq' ? numberLabel(view.control.state.type) : infoOf(id).label;
}

/** Help, unit, examples and buttons of the field in use. */
function Help({ view, id }: { view: FormView; id: string }) {
  const { control } = view;
  const { name } = pathOf(id);
  const text = fieldOf(control.form, id)?.text ?? '';
  const more = nextBox(control.form, id);
  const canBeMissing = dropKind(control.state.type, control.form, id) === 'missing';
  const examples = isMissing(text) ? [] : examplesOf(view, id);
  return (
    <>
      <span>
        <strong>{helpTitle(view, id)}</strong> {infoOf(id).help}
      </span>
      {hasUnit(name) ? <Units view={view} name={name} /> : null}
      {examples.map((example) => (
        <button
          key={example}
          type="button"
          className="tf-chip wp-mono"
          onClick={() => {
            control.act((state) => typeValue(state, id, example));
            control.go(id);
          }}
        >
          {example}
        </button>
      ))}
      {more ? (
        <button
          type="button"
          className="tf-chip tf-chip--strong"
          onClick={() => control.act((state) => openField(state, more))}
        >
          + {MORE_LABELS[name]}
        </button>
      ) : null}
      {canBeMissing ? (
        <button
          type="button"
          className="tf-chip tf-chip--strong tf-chip--end"
          aria-pressed={isMissing(text)}
          onClick={() => control.act((state) => dropField(state, id))}
        >
          {FORM_COPY.notAvailable}
        </button>
      ) : null}
    </>
  );
}

/** Words when no field is in use. */
function idleText(view: FormView): string {
  const { form } = view.control;
  if (form.other.length > 0) {
    return FORM_COPY.someOther;
  }
  return form.fields.some((field) => !FIXED.has(pathOf(field.id).name))
    ? FORM_COPY.allRead
    : FORM_COPY.empty;
}

/** Undo of the last removal, while the report is as it left it. */
function UndoBar({ view }: { view: FormView }) {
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
 * Strip above the fields.
 * @example
 * // <FormStrip view={view} />
 */
export function FormStrip({ view }: { view: FormView }) {
  const { control, checks } = view;
  const { focus } = control;
  const hasHelp = focus !== null && pathOf(focus).name !== 'kind';
  // A report with a label on each line reads the same as its form.
  const hasGroups = !isLabelType(control.state.type);
  const problem =
    checks.problem === 'offline' ? FORM_COPY.offline : FORM_COPY.checksFailed;
  return (
    <div className="tf-part tf-strip" data-testid="form-strip">
      {hasGroups ? (
        <div role="group" aria-label={FORM_COPY.stripLabel} className="tf-groups">
          {groupsOf(view).map((field) => (
            <Group key={field.start} view={view} field={field} />
          ))}
        </div>
      ) : null}
      <div className="tf-help">
        {hasHelp ? <Help view={view} id={focus} /> : <span>{idleText(view)}</span>}
        <UndoBar view={view} />
      </div>
      {checks.problem ? (
        <p role="status" className="tf-problem">
          {problem}
        </p>
      ) : null}
    </div>
  );
}
