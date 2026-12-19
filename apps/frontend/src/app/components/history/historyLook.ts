/**
 * Label, tone and empty text of each History group.
 * [Corpus: ui-style §History] [Corpus: fr FR-088]
 */
import type { HistoryGroupId } from '@/utils/historyRows';
import { WORK_COPY } from '@/utils/workPagesCopy';

/** Label, tone and empty text of each group. */
export const GROUP_LOOK: Record<
  HistoryGroupId,
  { label: string; tone: string; tag: string; empty: string }
> = {
  attn: {
    label: WORK_COPY.groupAttention,
    tone: 'wp-tone-error',
    tag: 'wp-tag--error',
    empty: WORK_COPY.attentionNone,
  },
  prog: {
    label: WORK_COPY.groupProgress,
    tone: 'wp-tone-info',
    tag: 'wp-tag--info',
    empty: WORK_COPY.progressNone,
  },
  done: {
    label: WORK_COPY.groupFinished,
    tone: 'wp-tone-success',
    tag: 'wp-tag--success',
    empty: WORK_COPY.finishedEmpty,
  },
  trash: {
    label: WORK_COPY.groupTrash,
    tone: 'wp-tone-trash',
    tag: 'wp-tag--muted',
    empty: WORK_COPY.trashEmpty,
  },
};
