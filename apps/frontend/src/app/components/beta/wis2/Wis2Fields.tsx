/**
 * Parts of the WIS2 setup steps: the step row (tag and edge as the design
 * script sets them), a labelled text field with hint and inline error, and
 * steps 1 and 2. Step 2 shows no Username or Password field: sign-in details
 * are not collected until the connection to the CMO node exists.
 * [Corpus: ui-style] [Corpus: fr FR-097] [Corpus: dissemination-posture]
 */

import type { ReactNode } from 'react';

import { Button } from '@/app/components/ui/button';
import { WIS2_TEXT } from '@/utils/wis2SetupCopy';
import {
  WIS2_FIELD_ID,
  type Wis2Draft,
  type Wis2Errors,
  type Wis2Field,
  type Wis2StepId,
  type Wis2TextField,
} from '@/utils/wis2SetupForm';
import type { Wis2StepState, Wis2StepView } from '@/utils/wis2SetupSteps';
import {
  BetaAccordion,
  BetaTag,
  type BetaEdge,
  type BetaTone,
} from '../BetaPrimitives';
import { BetaTip } from '../BetaTip';

const STATE_TONE: Record<Wis2StepState, BetaTone> = {
  done: 'ok',
  todo: 'todo',
  optional: 'neutral',
};

const STATE_EDGE: Record<Wis2StepState, BetaEdge> = {
  done: 'ok',
  todo: 'warn',
  optional: 'neutral',
};

const STATE_TEXT: Record<Wis2StepState, string> = {
  done: WIS2_TEXT.stateDone,
  todo: WIS2_TEXT.stateTodo,
  optional: WIS2_TEXT.stateOptional,
};

/**
 * Props for {@link Wis2Step}.
 * @example
 * const _ = true;
 */
export interface Wis2StepProps {
  /** Step id. */
  id: Wis2StepId;
  /** Small grey line. */
  kicker: string;
  /** State and summary line. */
  view: Wis2StepView;
  /** Open step. */
  open: Wis2StepId | null;
  /** Open or close a step. */
  onOpen: (id: Wis2StepId | null) => void;
  /** Step content. */
  children: ReactNode;
}

/**
 * One step accordion with its state tag.
 *
 * @param props.id - Step id
 * @param props.kicker - Small grey line
 * @param props.view - State and summary line
 * @param props.open - Open step
 * @param props.onOpen - Open or close a step
 * @param props.children - Step content
 * @example
 * const _ = true;
 */
export function Wis2Step({ id, kicker, view, open, onOpen, children }: Wis2StepProps) {
  const on = open === id;
  return (
    <BetaAccordion
      id={`wis2-${id}`}
      kicker={kicker}
      line={<bdi data-testid={`wis2-step-${id.slice(1)}-line`}>{view.line}</bdi>}
      open={on}
      onToggle={() => onOpen(on ? null : id)}
      edge={on ? 'info' : STATE_EDGE[view.state]}
      testId={`wis2-step-${id.slice(1)}`}
      tag={
        <BetaTag
          tone={STATE_TONE[view.state]}
          testId={`wis2-step-${id.slice(1)}-state`}
        >
          {view.state === 'done' ? <span aria-hidden="true">✓ </span> : null}
          {STATE_TEXT[view.state]}
        </BetaTag>
      }
    >
      <div className="bp-wbody">{children}</div>
    </BetaAccordion>
  );
}

/**
 * Props for {@link Wis2TextInput}.
 * @example
 * const _ = true;
 */
export interface Wis2TextInputProps {
  /** Field. */
  field: Wis2TextField;
  /** Label content. */
  label: ReactNode;
  /** Draft. */
  draft: Wis2Draft;
  /** Shown errors. */
  errors: Wis2Errors;
  /** Change the draft. */
  onChange: (patch: Partial<Wis2Draft>) => void;
  /** Field lost focus. */
  onBlur: (field: Wis2Field) => void;
  /** Hint under the field. */
  hint?: string;
  /** Input type. */
  type?: 'text' | 'email';
  /** Use the mono font. */
  mono?: boolean;
  /** Draw a text area. */
  multiline?: boolean;
}

/**
 * Ids of the hint and error under a field, for `aria-describedby`.
 *
 * @param id - Field id
 * @param hint - Hint text
 * @param error - Error text
 * @returns Ids, or undefined
 */
function describedBy(id: string, hint?: string, error?: string): string | undefined {
  const ids = [hint ? `${id}-hint` : '', error ? `${id}-err` : ''].filter(Boolean);
  return ids.length > 0 ? ids.join(' ') : undefined;
}

/**
 * Props for {@link Wis2FieldNotes}.
 * @example
 * const _ = true;
 */
export interface Wis2FieldNotesProps {
  /** Field id. */
  id: string;
  /** Hint text. */
  hint?: string;
  /** Error text. */
  error?: string;
}

/**
 * Hint and inline error under a field.
 *
 * @param props.id - Field id
 * @param props.hint - Hint text
 * @param props.error - Error text
 * @example
 * const _ = true;
 */
export function Wis2FieldNotes({ id, hint, error }: Wis2FieldNotesProps) {
  return (
    <>
      {hint ? (
        <span className="bp-hint" id={`${id}-hint`}>
          {hint}
        </span>
      ) : null}
      {error ? (
        <span className="bp-err" id={`${id}-err`} data-testid={`${id}-error`}>
          {error}
        </span>
      ) : null}
    </>
  );
}

/**
 * Labelled text field with a hint and an inline error.
 *
 * @param props - Field, label, draft, errors and handlers
 * @example
 * const _ = true;
 */
export function Wis2TextInput({
  field,
  label,
  draft,
  errors,
  onChange,
  onBlur,
  hint,
  type = 'text',
  mono = false,
  multiline = false,
}: Wis2TextInputProps) {
  const id = WIS2_FIELD_ID[field];
  const error = errors[field];
  const shared = {
    id,
    className: `bp-in${mono ? ' bp-mono' : ''}`,
    value: draft[field],
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy(id, hint, error),
    'data-testid': id,
    onBlur: () => onBlur(field),
  };
  return (
    <div>
      <label className="bp-lbl" htmlFor={id}>
        {label}
      </label>
      {multiline ? (
        <textarea
          {...shared}
          rows={3}
          onChange={(event) => onChange({ [field]: event.target.value })}
        />
      ) : (
        <input
          {...shared}
          type={type}
          onChange={(event) => onChange({ [field]: event.target.value })}
        />
      )}
      <Wis2FieldNotes id={id} hint={hint} error={error} />
    </div>
  );
}

/**
 * Props shared by the step bodies.
 * @example
 * const _ = true;
 */
export interface Wis2StepBodyProps {
  /** Draft. */
  draft: Wis2Draft;
  /** Shown errors. */
  errors: Wis2Errors;
  /** Change the draft. */
  onChange: (patch: Partial<Wis2Draft>) => void;
  /** Field lost focus. */
  onBlur: (field: Wis2Field) => void;
}

/**
 * Step 1 body: centre name, country, centre-id and contact email.
 *
 * @param props - Draft, errors and handlers
 * @example
 * const _ = true;
 */
export function Wis2CentreBody(props: Wis2StepBodyProps) {
  return (
    <div className="bp-grid bp-grid--220">
      <Wis2TextInput {...props} field="centreName" label={WIS2_TEXT.centreName} />
      <Wis2TextInput {...props} field="country" label={WIS2_TEXT.country} />
      <Wis2TextInput
        {...props}
        field="centreId"
        mono
        hint={WIS2_TEXT.centreIdHint}
        label={<BetaTip tip={WIS2_TEXT.centreIdTip}>{WIS2_TEXT.centreId}</BetaTip>}
      />
      <Wis2TextInput
        {...props}
        field="contactEmail"
        type="email"
        hint={WIS2_TEXT.contactEmailHint}
        label={WIS2_TEXT.contactEmail}
      />
    </div>
  );
}

/**
 * Step 2 body: the fixed node address, a note that no sign-in details are
 * collected yet, and a Test connection button that stays off.
 *
 * @example
 * const _ = true;
 */
export function Wis2ConnectionBody() {
  return (
    <>
      <div className="bp-grid bp-grid--220">
        <div>
          <span className="bp-lbl">{WIS2_TEXT.nodeAddress}</span>
          <div
            className="bp-mono"
            data-testid="wis2-node-address"
            style={{
              minHeight: 'calc(44 * var(--px))',
              display: 'flex',
              alignItems: 'center',
              padding: '0 calc(12 * var(--px))',
              background: 'var(--muted)',
              border: '1px solid var(--rule)',
              overflowWrap: 'anywhere',
            }}
          >
            {WIS2_TEXT.nodeAddressValue}
          </div>
          <span className="bp-hint">{WIS2_TEXT.nodeAddressHint}</span>
        </div>
      </div>
      <div
        data-testid="wis2-credentials-note"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 'calc(8 * var(--px)) calc(16 * var(--px))',
          padding: 'calc(12 * var(--px)) calc(14 * var(--px))',
          background: 'var(--info-surface)',
          border: '1px solid var(--info-border)',
          color: 'var(--info-text)',
        }}
      >
        <p
          id="wis2-credentials-text"
          style={{ flex: '1 1 calc(240 * var(--px))', margin: 0 }}
        >
          {WIS2_TEXT.credentialsNote}
        </p>
        <BetaTag tone="todo" testId="wis2-not-connected-tag">
          {WIS2_TEXT.notConnectedTag}
        </BetaTag>
      </div>
      <div
        className="bp-actions"
        style={{ gap: 'calc(8 * var(--px)) calc(16 * var(--px))' }}
      >
        <Button
          type="button"
          variant="outline"
          disabled
          aria-describedby="wis2-credentials-text"
          data-testid="wis2-test-connection"
        >
          {WIS2_TEXT.testConnection}
        </Button>
        <span
          role="status"
          className="bp-fg-muted"
          style={{ fontWeight: 600 }}
          data-testid="wis2-connection-status"
        >
          {WIS2_TEXT.notTested}
        </span>
      </div>
    </>
  );
}
