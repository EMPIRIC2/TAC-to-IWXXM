/**
 * Fields of a SIGMET or AIRMET: its heading, the hazard, and the area on a map
 * and as corners.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109] [Corpus: fr FR-110]
 */
import { inputId } from '@/hooks/useTacForm';
import { useDraft } from '@/hooks/useDraft';
import { HAZARD_COPY, numberLabel } from '@/utils/convertHazardCopy';
import { typeValue } from '@/utils/tacForm/actions';
import { areaStatus, areaText, cornerLines } from '@/utils/tacForm/corners';
import { hazardLines } from '@/utils/tacForm/layout';
import { fieldOf } from '@/utils/tacForm/types';
import { FieldLines, FieldWords } from './FormField';
import { fieldClass, groupStatus, type FormView } from './formView';
import { MapSection } from './MapSection';
import { AddButtons } from './ObservationForm';

/** Area as one corner per line. */
function shownCorners(area: string): string {
  return cornerLines(area).join('\n');
}

/**
 * Corners of the area as text.
 * @example
 * // <Corners view={view} />
 */
export function Corners({ view }: { view: FormView }) {
  const { control } = view;
  const field = fieldOf(control.form, 'area');
  const area = field?.text ?? '';
  const draft = useDraft(
    shownCorners(area),
    (text) => shownCorners(areaText(text.split('\n'))),
    (text) =>
      control.act((state) => typeValue(state, 'area', areaText(text.split('\n')))),
  );
  const found = field ? groupStatus(view, field) : null;
  const status = found && found.level !== 'ok' ? found : areaStatus(area);
  const id = inputId('area');
  return (
    <div className={fieldClass(status.level, control.focus === 'area')}>
      <label className="wp-lbl" htmlFor={id}>
        {HAZARD_COPY.corners}
      </label>
      <textarea
        id={id}
        className="wp-in wp-mono tf-input tf-corners"
        spellCheck={false}
        aria-invalid={status.level === 'error'}
        aria-describedby={`${id}-words`}
        value={draft.text}
        onChange={(event) => draft.onText(event.target.value.toUpperCase())}
        onFocus={() => control.onFocus('area')}
      />
      <FieldWords id={`${id}-words`} status={status} was="" />
    </div>
  );
}

/**
 * Form of a SIGMET or AIRMET.
 * @example
 * // <HazardForm view={view} />
 */
export function HazardForm({ view }: { view: FormView }) {
  const { form, state } = view.control;
  const { lines, adds } = hazardLines(form, state);
  const [heading, ...hazard] = lines as [string[], ...string[][]];
  return (
    <>
      <div className="tf-part">
        <h3 className="tf-title">{HAZARD_COPY.reportSection}</h3>
        <FieldLines
          view={view}
          lines={[heading]}
          labels={{ seq: numberLabel(state.type) }}
        />
      </div>
      <div className="tf-part">
        <h3 className="tf-title">{HAZARD_COPY.hazardSection}</h3>
        <FieldLines view={view} lines={hazard} />
        <div className="tf-buttons">
          <AddButtons view={view} ids={adds} />
        </div>
      </div>
      <div className="tf-part tf-draw">
        <MapSection key={state.type} view={view} />
        <Corners view={view} />
      </div>
    </>
  );
}
