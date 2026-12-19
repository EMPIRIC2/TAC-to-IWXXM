/**
 * Step 2 "Bulletin heading": the heading preview, the six fields, the
 * station defaults and the reset button.
 * [Corpus: ui-style] [Corpus: fr FR-090..FR-097]
 */

import { useState } from 'react';

import type { HeadingField, HeadingValues } from '@/utils/disseminationApi';
import type { ErrorView } from '@/utils/disseminationForms';
import { DC } from '@/utils/disseminationPageCopy';
import { stepLine, stepMeta } from '@/utils/disseminationSteps';
import { Button } from '../../ui/button';
import { BetaAccordion } from '../BetaPrimitives';
import { HeadingFields, HeadingPreview } from './DissemHeadingFields';
import { MessageLine, StepTag } from './DissemParts';
import {
  DissemStationDefaults,
  type DissemStationDefaultsProps,
} from './DissemStationDefaults';

/**
 * Props for {@link DissemStepHeading}.
 * @example
 * const _ = true;
 */
export interface DissemStepHeadingProps {
  /** Open step. */
  step: number;
  /** Summary line. */
  summary: string;
  /** Whether every required heading field has a value. */
  complete: boolean;
  /** Values after overrides. */
  values: HeadingValues;
  /** Text shown in each input. */
  shown: Record<HeadingField, string>;
  /** Overridden fields. */
  overrides: HeadingField[];
  /** Field errors. */
  errors: Partial<Record<HeadingField, string>>;
  /** Whether the builder runs. */
  loading: boolean;
  /** Builder error. */
  error: ErrorView | null;
  /** Station defaults panel. */
  defaults: DissemStationDefaultsProps;
  /** Open this step. */
  onOpen: () => void;
  /** Set one field. */
  onEdit: (field: HeadingField, value: string) => void;
  /** Drop the operator's changes. */
  onReset: () => void;
  /** Go to step 3. */
  onNext: () => void;
}

/**
 * Step 2 accordion.
 *
 * @param props - See {@link DissemStepHeadingProps}
 * @example
 * const _ = true;
 */
export function DissemStepHeading(props: DissemStepHeadingProps) {
  const meta = stepMeta(2, props.step, props.complete);
  const [touched, setTouched] = useState<ReadonlySet<HeadingField>>(new Set());
  const [nextPressed, setNextPressed] = useState(false);
  const touch = (field: HeadingField) =>
    setTouched((current) => new Set(current).add(field));
  return (
    <BetaAccordion
      id="dissem-step2"
      kicker={DC.step2}
      line={stepLine(2, props.step, props.summary)}
      tag={<StepTag n={2} meta={meta} />}
      open={meta.open}
      onToggle={props.onOpen}
      edge={meta.edge}
      testId="dissem-step2"
    >
      <div className="bp-body">
        {props.loading ? (
          <p
            role="status"
            className="bp-small"
            style={{ margin: 0 }}
            data-testid="dissem-heading-loading"
          >
            {DC.headingLoading}
          </p>
        ) : null}
        {props.error ? (
          <MessageLine kind="error" testId="dissem-heading-error">
            {props.error.message}
          </MessageLine>
        ) : null}
        <HeadingPreview values={props.values} overrides={props.overrides} />
        <HeadingFields
          values={props.values}
          shown={props.shown}
          overrides={props.overrides}
          errors={props.errors}
          touched={(field) => nextPressed || touched.has(field)}
          onEdit={(field, value) => {
            touch(field);
            props.onEdit(field, value);
          }}
          onBlur={touch}
        />
        <DissemStationDefaults {...props.defaults} />
        <div className="bp-btnrow" style={{ justifyContent: 'space-between' }}>
          <Button
            variant="ghost"
            style={{ padding: 0 }}
            onClick={() => {
              setTouched(new Set());
              setNextPressed(false);
              props.onReset();
            }}
            data-testid="dissem-reset"
          >
            {DC.reset}
          </Button>
          <Button
            onClick={() => {
              setNextPressed(true);
              props.onNext();
            }}
            data-testid="dissem-next-3"
          >
            {DC.next3}
          </Button>
        </div>
      </div>
    </BetaAccordion>
  );
}
