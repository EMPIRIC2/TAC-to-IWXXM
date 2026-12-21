/**
 * "Send this bulletin?" dialog. It opens only when sending is connected,
 * or in a dev-build review preview; today sending is not connected.
 * [Corpus: ui-style §Dialogs] [Corpus: fr FR-090..FR-097]
 */

import { DC } from '@/utils/disseminationPageCopy';
import { Button } from '../../ui/button';
import { BetaAlert, BetaAlertCancelButton } from '../BetaDialogs';

/**
 * Props for {@link DissemConfirmDialog}.
 * @example
 * const _ = true;
 */
export interface DissemConfirmDialogProps {
  /** Whether the dialog is open. */
  open: boolean;
  /** Close without sending. */
  onCancel: () => void;
  /** Send. */
  onSend: () => void;
  /** Heading line. */
  heading: string;
  /** Reports and format, such as `1 METAR · TAC`. */
  report: string;
  /** Whether every report passed; null when no report is chosen. */
  passed: boolean | null;
  /** Channel name. */
  via: string;
  /** Recipient. */
  to: string;
  /** Bulletin text. */
  text: string;
}

const DT_STYLE = {
  color: 'var(--muted-foreground)',
  fontSize: '0.875rem',
  lineHeight: 'calc(20 * var(--px))',
};

/**
 * Confirm dialog.
 *
 * @param props - See {@link DissemConfirmDialogProps}
 * @example
 * const _ = true;
 */
export function DissemConfirmDialog(props: DissemConfirmDialogProps) {
  return (
    <BetaAlert
      open={props.open}
      onClose={props.onCancel}
      title={DC.confirmHead}
      description={DC.confirmSub}
      testId="dissem-confirm"
      actions={
        <>
          <BetaAlertCancelButton testId="dissem-confirm-cancel">
            {DC.cancel}
          </BetaAlertCancelButton>
          <Button onClick={props.onSend} data-testid="dissem-confirm-send">
            {DC.sendNow}
          </Button>
        </>
      }
    >
      <dl
        style={{
          display: 'grid',
          gridTemplateColumns: 'calc(96 * var(--px)) minmax(0, 1fr)',
          gap: 'calc(8 * var(--px)) calc(12 * var(--px))',
          margin: 0,
        }}
      >
        <dt style={DT_STYLE}>{DC.heading}</dt>
        <dd className="bp-mono" style={{ margin: 0, fontWeight: 600 }}>
          {props.heading}
        </dd>
        <dt style={DT_STYLE}>{DC.report}</dt>
        <dd style={{ margin: 0 }} data-testid="dissem-confirm-report">
          {props.report}
          {props.passed === null ? null : (
            <>
              {' · '}
              <span
                className={props.passed ? 'bp-fg-ok' : 'bp-fg-bad'}
                style={{ fontWeight: 600 }}
              >
                <span aria-hidden="true">{props.passed ? '✓ ' : '✕ '}</span>
                {props.passed ? DC.passed : DC.failed}
              </span>
            </>
          )}
        </dd>
        <dt style={DT_STYLE}>{DC.step3}</dt>
        <dd style={{ margin: 0 }}>{props.via}</dd>
        <dt style={DT_STYLE}>{DC.to}</dt>
        <dd style={{ margin: 0 }}>
          <bdi data-testid="dissem-confirm-to">{props.to}</bdi>
        </dd>
      </dl>
      <pre className="bp-code" data-testid="dissem-confirm-text">
        {props.text}
      </pre>
    </BetaAlert>
  );
}
