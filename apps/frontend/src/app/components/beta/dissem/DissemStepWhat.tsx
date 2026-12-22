/**
 * Step 1 "What to send": the operator's converted reports as pick rows,
 * the format radio group and the link to Convert.
 * [Corpus: ui-style] [Corpus: fr FR-090..FR-097]
 */

import type { AppView } from '@/utils/appRoutes';
import type { DissemFormat } from '@/utils/disseminationApi';
import { DC } from '@/utils/disseminationPageCopy';
import type { PickReport } from '@/utils/disseminationReports';
import { stepLine, stepMeta } from '@/utils/disseminationSteps';
import { ShellLink } from '../../ShellLink';
import { Button } from '../../ui/button';
import { BetaAccordion } from '../BetaPrimitives';
import { MessageLine, ResultTag, StepTag } from './DissemParts';

const FORMATS: readonly { value: DissemFormat; label: string }[] = [
  { value: 'tac', label: DC.formatTac },
  { value: 'iwxxm', label: DC.formatIwxxm },
  { value: 'both', label: DC.formatBoth },
];

/**
 * Props for {@link DissemStepWhat}.
 * @example
 * const _ = true;
 */
export interface DissemStepWhatProps {
  /** Open step. */
  step: number;
  /** Summary line. */
  summary: string;
  /** Report rows. */
  reports: PickReport[];
  /** Chosen row ids. */
  picked: string[];
  /** Format. */
  format: DissemFormat;
  /** Show "choose at least one". */
  pickError: boolean;
  /** Open this step. */
  onOpen: () => void;
  /** Choose or unchoose a report. */
  onToggle: (id: string) => void;
  /** Pick a format. */
  onFormat: (format: DissemFormat) => void;
  /** Go to step 2. */
  onNext: () => void;
  /** Open a page without a reload. */
  onNavigate: (view: AppView) => void;
}

/**
 * Props for {@link PickRow}.
 * @example
 * const _ = true;
 */
interface PickRowProps {
  /** Report row. */
  report: PickReport;
  /** Whether it is chosen. */
  checked: boolean;
  /** Choose or unchoose it. */
  onToggle: (id: string) => void;
}

/**
 * One report with its checkbox.
 *
 * @param props.report - Report row
 * @param props.checked - Whether it is chosen
 * @param props.onToggle - Choose or unchoose it
 * @example
 * const _ = true;
 */
function PickRow({ report, checked, onToggle }: PickRowProps) {
  return (
    <li>
      <label
        className={`bp-pick${checked ? ' bp-pick--on' : ''}`}
        data-testid={`dissem-pick-${report.id}`}
      >
        <input
          type="checkbox"
          className="bp-ck"
          checked={checked}
          onChange={() => onToggle(report.id)}
          data-testid={`dissem-pick-${report.id}-check`}
        />
        <span
          className="bp-tag bp-tone-outline"
          style={{ minWidth: 'calc(64 * var(--px))' }}
        >
          {report.product}
        </span>
        <span
          className="bp-mono bp-grow"
          style={{ fontSize: 'var(--text-nav)', overflowWrap: 'anywhere' }}
        >
          {report.tac}
        </span>
        <ResultTag passed={report.passed} />
      </label>
    </li>
  );
}

/**
 * Step 1 accordion.
 *
 * @param props - See {@link DissemStepWhatProps}
 * @example
 * const _ = true;
 */
export function DissemStepWhat(props: DissemStepWhatProps) {
  const complete = props.picked.length > 0;
  const meta = stepMeta(1, props.step, complete);
  const addLink = (
    <ShellLink
      view="converter"
      onNavigate={props.onNavigate}
      data-testid="dissem-add-from"
    >
      {DC.addFrom}
    </ShellLink>
  );
  return (
    <BetaAccordion
      id="dissem-step1"
      kicker={DC.step1}
      line={complete ? stepLine(1, props.step, props.summary) : DC.chooseOne}
      tag={<StepTag n={1} meta={meta} />}
      open={meta.open}
      onToggle={props.onOpen}
      edge={meta.edge}
      testId="dissem-step1"
    >
      <div className="bp-body">
        {props.reports.length === 0 ? (
          <p
            className="bp-fg-secondary"
            style={{ margin: 0 }}
            data-testid="dissem-reports-empty"
          >
            {DC.noReports} {addLink}
          </p>
        ) : (
          <ul
            className="bp-stack"
            style={{
              listStyle: 'none',
              margin: 0,
              padding: 0,
              gap: 'calc(6 * var(--px))',
            }}
          >
            {props.reports.map((report) => (
              <PickRow
                key={report.id}
                report={report}
                checked={props.picked.includes(report.id)}
                onToggle={props.onToggle}
              />
            ))}
          </ul>
        )}
        <div className="bp-bar" style={{ padding: 0, justifyContent: 'space-between' }}>
          <div
            role="radiogroup"
            aria-label={DC.format}
            className="bp-actions"
            style={{ gap: 'calc(16 * var(--px))' }}
          >
            {FORMATS.map((option) => (
              <label key={option.value} className="bp-check">
                <input
                  type="radio"
                  name="dissem-format"
                  checked={props.format === option.value}
                  onChange={() => props.onFormat(option.value)}
                  data-testid={`dissem-format-${option.value}`}
                />
                {option.label}
              </label>
            ))}
          </div>
          {props.reports.length > 0 ? addLink : null}
        </div>
        {props.pickError ? (
          <MessageLine kind="error" testId="dissem-pick-error">
            {DC.chooseOne}
          </MessageLine>
        ) : null}
        <div className="bp-btnrow">
          <Button onClick={props.onNext} data-testid="dissem-next-2">
            {DC.next2}
          </Button>
        </div>
      </div>
    </BetaAccordion>
  );
}
