/**
 * Centred alert that asks before a contact or a draft is deleted.
 * [Corpus: ui-style §Dialogs]
 */

import { DC } from '@/utils/disseminationPageCopy';
import { Button } from '../../ui/button';
import { BetaAlert, BetaAlertCancelButton } from '../BetaDialogs';
import { MessageLine } from './DissemParts';

/**
 * Props for {@link DissemDeleteAlert}.
 * @example
 * const _ = true;
 */
export interface DissemDeleteAlertProps {
  /** Whether the alert is open. */
  open: boolean;
  /** Title. */
  title: string;
  /** Sentence under the title. */
  description: string;
  /** Name of the item, shown in bold. */
  name: string;
  /** Close without deleting. */
  onCancel: () => void;
  /** Delete. */
  onConfirm: () => void;
  /** Delete error, or null. */
  error: string | null;
  /** Test id. */
  testId: string;
}

/**
 * Delete confirmation.
 *
 * @param props - See {@link DissemDeleteAlertProps}
 * @example
 * const _ = true;
 */
export function DissemDeleteAlert(props: DissemDeleteAlertProps) {
  return (
    <BetaAlert
      open={props.open}
      onClose={props.onCancel}
      title={props.title}
      description={props.description}
      narrow
      testId={props.testId}
      actions={
        <>
          <BetaAlertCancelButton testId={`${props.testId}-cancel`}>
            {DC.cancel}
          </BetaAlertCancelButton>
          <Button onClick={props.onConfirm} data-testid={`${props.testId}-confirm`}>
            {DC.delete}
          </Button>
        </>
      }
    >
      <p style={{ margin: 0, fontWeight: 600 }}>
        <bdi data-testid={`${props.testId}-name`}>{props.name}</bdi>
      </p>
      {props.error ? (
        <MessageLine kind="error" testId={`${props.testId}-error`}>
          {props.error}
        </MessageLine>
      ) : null}
    </BetaAlert>
  );
}
