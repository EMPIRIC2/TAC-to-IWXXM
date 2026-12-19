/**
 * Heading preview (dark box with overridden parts marked) and the six
 * heading fields of step 2, each with its tooltip and Auto, Overridden or
 * Optional tag.
 * [Corpus: ui-style] [Corpus: dissemination-posture §Key Findings 8]
 */

import type { HeadingField, HeadingValues } from '@/utils/disseminationApi';
import {
  fieldTag,
  headingParts,
  type FieldTag,
  type HeadingPart,
} from '@/utils/disseminationHeading';
import { DC, DF, DT } from '@/utils/disseminationPageCopy';
import { BetaTag } from '../BetaPrimitives';
import { BetaTip } from '../BetaTip';

const CODES: Record<HeadingField, string> = {
  t1t2: 'T1T2',
  a1a2: 'A1A2',
  ii: 'ii',
  cccc: 'CCCC',
  yygggg: 'YYGGgg',
  bbb: 'BBB',
};

const TEXT_FIELDS: readonly HeadingField[] = ['t1t2', 'a1a2', 'ii', 'cccc', 'yygggg'];

const BBB_OPTIONS: readonly { value: string; label: string }[] = [
  { value: '', label: DC.bbbNone },
  { value: 'RRA', label: DC.bbbRra },
  { value: 'CCA', label: DC.bbbCca },
  { value: 'AAA', label: DC.bbbAaa },
];

const TAGS: Record<
  Exclude<FieldTag, 'missing'>,
  { tone: 'ok' | 'beta' | 'neutral'; label: string }
> = {
  auto: { tone: 'ok', label: DC.auto },
  over: { tone: 'beta', label: DC.overridden },
  optional: { tone: 'neutral', label: DC.optional },
};

/**
 * Props for {@link HeadingPreview}.
 * @example
 * const _ = true;
 */
export interface HeadingPreviewProps {
  /** Heading values. */
  values: HeadingValues;
  /** Overridden fields. */
  overrides: HeadingField[];
}

/**
 * Draw heading parts, marking overridden ones.
 *
 * @param parts - Heading parts
 * @returns Elements
 * @example
 * const _ = true;
 */
function partNodes(parts: HeadingPart[]) {
  return parts.map((part) => (
    <span key={part.field}>
      {part.before}
      <span
        data-over={part.over ? 'true' : undefined}
        style={part.over ? { color: 'var(--beta-fill)' } : undefined}
      >
        {part.text}
      </span>
    </span>
  ));
}

/**
 * Dark box with the TAC heading and the IWXXM heading.
 *
 * @param props.values - Heading values
 * @param props.overrides - Overridden fields
 * @example
 * const _ = true;
 */
export function HeadingPreview({ values, overrides }: HeadingPreviewProps) {
  return (
    <div
      className="bp-bar"
      style={{
        alignItems: 'baseline',
        gap: 'calc(8 * var(--px)) calc(20 * var(--px))',
        padding: 'calc(14 * var(--px)) calc(16 * var(--px))',
        background: 'var(--selected)',
        color: 'var(--on-solid)',
      }}
      data-testid="dissem-heading-preview"
    >
      <span
        className="bp-mono"
        style={{ fontSize: '1.714rem', fontWeight: 600, letterSpacing: '.04em' }}
        data-testid="dissem-heading-tac"
      >
        {partNodes(headingParts(values, overrides))}
      </span>
      <span className="bp-small" style={{ color: 'var(--border)' }}>
        {DC.iwxxm}{' '}
        <span
          className="bp-mono"
          style={{ color: 'var(--on-solid)' }}
          data-testid="dissem-heading-iwxxm"
        >
          {partNodes(headingParts(values, [], true))}
        </span>
      </span>
    </div>
  );
}

/**
 * Props for {@link HeadingFields}.
 * @example
 * const _ = true;
 */
export interface HeadingFieldsProps {
  /** Values after overrides. */
  values: HeadingValues;
  /** Text shown in each input. */
  shown: Record<HeadingField, string>;
  /** Overridden fields. */
  overrides: HeadingField[];
  /** Field errors from the check. */
  errors: Partial<Record<HeadingField, string>>;
  /** Whether a field's error may show (edited, left, or Next pressed). */
  touched: (field: HeadingField) => boolean;
  /** Set one field. */
  onEdit: (field: HeadingField, value: string) => void;
  /** A field lost focus. */
  onBlur: (field: HeadingField) => void;
}

/**
 * Props for {@link FieldBox}.
 * @example
 * const _ = true;
 */
interface FieldBoxProps extends HeadingFieldsProps {
  /** Field. */
  field: HeadingField;
}

/**
 * Error text of a field: the check's text, else "Fill in" when it is empty.
 *
 * @param tag - Field tag
 * @param checked - Error from the check
 * @returns Error text, or undefined
 * @example
 * const _ = true;
 */
function fieldError(tag: FieldTag, checked: string | undefined): string | undefined {
  return checked ?? (tag === 'missing' ? DC.fillIn : undefined);
}

/**
 * One heading field.
 *
 * @param props - See {@link FieldBoxProps}
 * @example
 * const _ = true;
 */
function FieldBox(props: FieldBoxProps) {
  const { field, values, shown, overrides, errors, onEdit } = props;
  const over = overrides.includes(field);
  const tag = fieldTag(field, values[field], over);
  // No red border or error on first open: only once the operator has
  // edited or left the field, or pressed Next.
  const error = props.touched(field) ? fieldError(tag, errors[field]) : undefined;
  const id = `dissem-h-${field}`;
  const common = {
    id,
    onBlur: () => props.onBlur(field),
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? `${id}-err` : undefined,
    'data-testid': id,
  };
  return (
    <div className={`bp-fld${over ? ' bp-fld--over' : ''}`} data-testid={`${id}-box`}>
      <label htmlFor={id} className="bp-fld__lbl">
        {DF[field]}{' '}
        <BetaTip tip={DT[field]}>
          <span className="bp-mono bp-fg-muted">{CODES[field]}</span>
        </BetaTip>
      </label>
      {field === 'bbb' ? (
        <select
          {...common}
          className="bp-in"
          value={shown.bbb}
          onChange={(e) => onEdit('bbb', e.target.value)}
        >
          {BBB_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : (
        <input
          {...common}
          className="bp-in bp-mono"
          style={{ fontWeight: 600 }}
          value={shown[field]}
          maxLength={6}
          autoComplete="off"
          onChange={(e) => onEdit(field, e.target.value.toUpperCase())}
        />
      )}
      {tag === 'missing' ? null : (
        <div>
          <BetaTag tone={TAGS[tag].tone} testId={`${id}-tag`}>
            {TAGS[tag].label}
          </BetaTag>
        </div>
      )}
      {error ? (
        <span
          id={`${id}-err`}
          className="bp-err"
          style={{ marginTop: 0 }}
          data-testid={`${id}-err`}
        >
          {error}
        </span>
      ) : null}
    </div>
  );
}

/**
 * The six heading fields.
 *
 * @param props - See {@link HeadingFieldsProps}
 * @example
 * const _ = true;
 */
export function HeadingFields(props: HeadingFieldsProps) {
  return (
    <div className="bp-flds" data-testid="dissem-heading-fields">
      {[...TEXT_FIELDS, 'bbb' as const].map((field) => (
        <FieldBox key={field} field={field} {...props} />
      ))}
    </div>
  );
}
