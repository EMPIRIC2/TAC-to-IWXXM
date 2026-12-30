/**
 * Report being built, one button per group, with the help of the field in use.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import { FORM_COPY, MORE_LABELS } from '@/utils/convertFormCopy';
import { numberLabel } from '@/utils/convertHazardCopy';
import { dropField, openField, typeValue } from '@/utils/tacForm/actions';
import { dropKind, nextBox } from '@/utils/tacForm/layout';
import { fieldOf, isLabelType, pathOf } from '@/utils/tacForm/types';
import { hasUnit, isMissing } from '@/utils/tacForm/units';
import { CheckProblem, Groups, UndoBar, Units } from './FormStripParts';
import { examplesOf, infoOf, isFixedWord, type FormView } from './formView';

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
      {hasUnit(name) ? <Units view={view} id={id} name={name} /> : null}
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
  return form.fields.some((field) => !isFixedWord(pathOf(field.id).name))
    ? FORM_COPY.allRead
    : FORM_COPY.empty;
}

/**
 * Strip above the fields.
 * @example
 * // <FormStrip view={view} />
 */
export function FormStrip({ view }: { view: FormView }) {
  const { control } = view;
  const { focus } = control;
  const hasHelp = focus !== null && pathOf(focus).name !== 'kind';
  // A report with a label on each line reads the same as its form.
  const hasGroups = !isLabelType(control.state.type);
  return (
    <div className="tf-part tf-strip" data-testid="form-strip">
      {hasGroups ? <Groups view={view} /> : null}
      <div className="tf-help">
        {hasHelp ? <Help view={view} id={focus} /> : <span>{idleText(view)}</span>}
        <UndoBar view={view} />
      </div>
      <CheckProblem view={view} />
    </div>
  );
}
