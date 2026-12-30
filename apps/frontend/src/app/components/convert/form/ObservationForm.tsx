/**
 * Fields of a METAR or SPECI, the report marks, and the groups to add.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109]
 */
import { MARK_WORDS } from '@/utils/convertFormCopy';
import { openField, toggleMark } from '@/utils/tacForm/actions';
import { observationLines } from '@/utils/tacForm/layout';
import { fieldOf } from '@/utils/tacForm/types';
import { FieldLines } from './FormField';
import { infoOf, type FormView } from './formView';

/**
 * Buttons that show a field which is not in the report.
 * @example
 * // <AddButtons view={view} ids={['rmk']} />
 */
export function AddButtons({ view, ids }: { view: FormView; ids: string[] }) {
  return ids.map((id) => (
    <button
      key={id}
      type="button"
      className="wp-btn tf-add"
      onClick={() => view.control.act((state) => openField(state, id))}
    >
      + {infoOf(id).label}
    </button>
  ));
}

/**
 * Form of a METAR or SPECI.
 * @example
 * // <ObservationForm view={view} />
 */
export function ObservationForm({ view }: { view: FormView }) {
  const { control } = view;
  const { lines, adds } = observationLines(control.form, control.state);
  const marks = Object.entries(MARK_WORDS) as [keyof typeof MARK_WORDS, string][];
  return (
    <div className="tf-part">
      <FieldLines view={view} lines={lines} />
      <div className="tf-buttons">
        {marks.map(([word, words]) => (
          <button
            key={word}
            type="button"
            className="wp-seg wp-mono tf-mark"
            title={words}
            aria-pressed={Boolean(fieldOf(control.form, word))}
            onClick={() => control.act((state) => toggleMark(state, word))}
          >
            {word}
          </button>
        ))}
        {adds.length > 0 ? <span aria-hidden="true" className="tf-divider" /> : null}
        <AddButtons view={view} ids={adds} />
      </div>
    </div>
  );
}
