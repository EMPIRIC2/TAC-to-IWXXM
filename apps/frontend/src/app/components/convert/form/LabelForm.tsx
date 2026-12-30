/**
 * Fields of an advisory or a volcano notice, one for each label.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-109] [Corpus: fr FR-110]
 */
import { useState } from 'react';

import { addStepLabel, HAZARD_COPY, removeStepLabel } from '@/utils/convertHazardCopy';
import { dropStep, openStep } from '@/utils/tacForm/hazardActions';
import {
  hoursOf,
  LABEL_SECTIONS,
  shownLabels,
  type LabelSection,
  type ShownLabels,
} from '@/utils/tacForm/labels';
import type { LabelReportType } from '@/utils/tacForm/types';
import { Field } from './FormField';
import type { FormView } from './formView';
import { MapSection } from './MapSection';
import { ObservedWeather } from './ObservedWeather';

/** Reports with long lines: their fields stand below each other. */
const IN_ROWS: readonly string[] = ['VAA', 'TCA'];
const LONG = /VA CLD|DETAILS/;

/** Buttons that add the next forecast step and take the last one out. */
function StepButtons({
  view,
  labels,
  shown,
}: {
  view: FormView;
  labels: readonly string[];
  shown: ShownLabels;
}) {
  const next = shown.hiddenHours[0];
  const last = shown.hours.at(-1);
  const at = (hour: number) => labels.filter((label) => hoursOf(label) === hour);
  return (
    <div className="tf-buttons">
      {next === undefined ? null : (
        <button
          type="button"
          className="wp-btn tf-add"
          onClick={() =>
            view.control.act((state) => openStep(state, at(next)[0] as string))
          }
        >
          {addStepLabel(next)}
        </button>
      )}
      {last === undefined ? null : (
        <button
          type="button"
          className="wp-btn wp-btn--ghost"
          onClick={() => view.control.act((state) => dropStep(state, at(last)))}
        >
          {removeStepLabel(last)}
        </button>
      )}
    </div>
  );
}

/** One section with its fields. */
function Section({ view, section }: { view: FormView; section: LabelSection }) {
  const { form, state } = view.control;
  const { title, labels } = section;
  const isForecast = labels.some((label) => hoursOf(label) !== null);
  const shown = shownLabels(section, form, state.open);
  const isInRows = IN_ROWS.includes(state.type);
  return (
    <div className="tf-part">
      <h3 className="tf-title">{title}</h3>
      {labels.includes('OBS SWX') ? (
        <ObservedWeather view={view} />
      ) : (
        <div className={isInRows ? 'tf-rows' : 'tf-line'}>
          {shown.labels.map((label) => (
            <div
              key={label}
              className={LONG.test(label) ? 'tf-cell tf-cell--long' : 'tf-cell'}
            >
              <Field view={view} id={label} label={label} />
            </div>
          ))}
        </div>
      )}
      {isForecast ? <StepButtons view={view} labels={labels} shown={shown} /> : null}
      <OptionalButtons view={view} labels={shown.optional} />
    </div>
  );
}

/** Buttons for the labels that only some reports have. */
function OptionalButtons({ view, labels }: { view: FormView; labels: string[] }) {
  return labels.length === 0 ? null : (
    <div className="tf-buttons">
      {labels.map((label) => (
        <button
          key={label}
          type="button"
          className="wp-btn tf-add"
          onClick={() => view.control.act((state) => openStep(state, label))}
        >
          + {label}
        </button>
      ))}
    </div>
  );
}

/** Map above the sections; it can be hidden. */
function HideableMap({ view }: { view: FormView }) {
  const [isOpen, setIsOpen] = useState(true);
  return (
    <div className="tf-part">
      <div className="tf-map-head">
        <h3 className="tf-title">{HAZARD_COPY.map}</h3>
        <button
          type="button"
          className="wp-btn wp-btn--ghost"
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
        >
          {isOpen ? HAZARD_COPY.hideMap : HAZARD_COPY.showMap}
        </button>
      </div>
      {isOpen ? <MapSection key={view.control.state.type} view={view} /> : null}
    </div>
  );
}

/**
 * Form of a VAA, TCA, SWXA or VONA.
 * @example
 * // <LabelForm view={view} />
 */
export function LabelForm({ view }: { view: FormView }) {
  const type = view.control.state.type as LabelReportType;
  return (
    <>
      {IN_ROWS.includes(type) ? <HideableMap view={view} /> : null}
      {LABEL_SECTIONS[type].map((section) => (
        <Section key={section.title} view={view} section={section} />
      ))}
    </>
  );
}
