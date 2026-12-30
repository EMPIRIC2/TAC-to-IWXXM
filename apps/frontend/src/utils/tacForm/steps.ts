/**
 * Questions of Guided: the fields of the form in order, by section, and which
 * of them a report can leave out.
 * [Corpus: ui-style §Convert] [Corpus: fr FR-111]
 */
import { FORM_COPY } from '../convertFormCopy';
import { GUIDED_COPY } from '../convertGuidedCopy';
import { fieldInfo, numberLabel } from '../convertHazardCopy';
import { formOf, type FormState } from './actions';
import { changesOf } from './changes';
import { hoursOf, LABEL_SECTIONS, shownLabels } from './labels';
import { forecastLines, hazardLines, observationLines } from './layout';
import type { TacForm } from './types';
import { isHazardType, isLabelType, otherInReport, pathOf } from './types';

/**
 * One question.
 * @example
 * // const step: GuidedStep = { id: 'wx#0', name: 'Weather', isOptional: true };
 */
export interface GuidedStep {
  id: string;
  name: string;
  isOptional: boolean;
}

/**
 * Questions that belong together; a METAR has one section without a title.
 * @example
 * // const section: GuidedSection = { title: 'Heading', steps: [] };
 */
export interface GuidedSection {
  title: string;
  steps: GuidedStep[];
}

/** Groups that a METAR or SPECI can be without. */
const OPTIONAL = new Set(['wx', 'trend', 'rvr', 'recent', 'shear', 'rmk']);

/** Whether a report of a line type can be without a field. */
function isOptionalGroup(id: string): boolean {
  const { row, name, index } = pathOf(id);
  if (row !== null) {
    return name !== 'kind' && name !== 'period';
  }
  return OPTIONAL.has(name) || (index ?? 0) > 0;
}

/** Name of a field: with a number when its group has more than one box. */
function nameOf(id: string, ids: readonly string[]): string {
  const { name, index } = pathOf(id);
  const base = id.replace(/#\d+$/, '#');
  const isOneOfMore = ids.filter((one) => one.startsWith(base)).length > 1;
  const label = name === 'kind' ? FORM_COPY.change : fieldInfo(name).label;
  return index !== null && isOneOfMore ? `${label} ${index + 1}` : label;
}

/** Section of a line report. */
function lineSection(title: string, lines: string[][]): GuidedSection {
  const ids = lines.flat();
  return {
    title,
    steps: ids.map((id) => ({
      id,
      name: nameOf(id, ids),
      isOptional: isOptionalGroup(id),
    })),
  };
}

/** Sections of a TAF: its heading, the base forecast, and each change. */
function forecastSections(form: TacForm, state: FormState): GuidedSection[] {
  return [
    lineSection('Report', [['station', 'time', 'valid']]),
    lineSection(FORM_COPY.baseForecast, forecastLines(form, state, -1).lines),
    ...changesOf(form).map(({ row, kind, period }) =>
      lineSection(`${kind} ${period}`.trim(), forecastLines(form, state, row).lines),
    ),
  ];
}

/** Sections of a SIGMET or AIRMET; the area has its own. */
function hazardSections(form: TacForm, state: FormState): GuidedSection[] {
  const [heading, hazard, details] = hazardLines(form, state).lines as [
    string[],
    string[],
    string[],
  ];
  const section = (title: string, ids: string[]) => ({
    title,
    steps: ids.map((id) => ({
      id,
      name: id === 'seq' ? numberLabel(state.type) : fieldInfo(id).label,
      isOptional:
        ['at', 'lev', 'mov'].includes(id) ||
        // An area in words has no field, so the corners are not needed.
        (id === 'area' && otherInReport(form).length > 0),
    })),
  });
  return [
    section(GUIDED_COPY.sectionHeading, heading),
    section(GUIDED_COPY.sectionHazard, hazard),
    section(GUIDED_COPY.sectionArea, ['area']),
    section(GUIDED_COPY.sectionDetails, details),
  ];
}

/**
 * Questions of a report, in the order of its form.
 * @param state - Form state
 * @example
 * // guidedSections(startState('METAR', ''))[0]?.steps[0]?.name; // 'Station'
 */
export function guidedSections(state: FormState): GuidedSection[] {
  const form = formOf(state);
  const { type } = state;
  if (isHazardType(type)) {
    return hazardSections(form, state);
  }
  if (isLabelType(type)) {
    return LABEL_SECTIONS[type]
      .map((section) => ({
        title: section.title,
        steps: shownLabels(section, form, state.open).labels.map((label) => ({
          id: label,
          name: fieldInfo(label).label,
          isOptional: hoursOf(label) !== null,
        })),
      }))
      .filter((section) => section.steps.length > 0);
  }
  return type === 'TAF'
    ? forecastSections(form, state)
    : [lineSection('', observationLines(form, state).lines)];
}
