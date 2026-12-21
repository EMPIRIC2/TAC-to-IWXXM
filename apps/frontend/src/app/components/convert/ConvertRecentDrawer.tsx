/**
 * Recent work drawer: the latest History items with their status, and a
 * link to History. Replaces the old Recent work sidebar.
 * [Corpus: ui-style §Convert §Recent work] [Corpus: fr FR-088]
 */
import type { WorkSession } from '@metar/shared';

import { formatShortWhen, groupOf } from '@/utils/historyRows';
import { stationOf } from '@/utils/historyBackend';
import { WORK_COPY } from '@/utils/workPagesCopy';
import { WorkDrawer } from '../workpages/WorkDrawer';

/** Tag of each History group in the drawer. */
const STATUS_TAG = {
  attn: ['wp-tag--error', WORK_COPY.statusFailed],
  prog: ['wp-tag--info', WORK_COPY.statusInProgress],
  done: ['wp-tag--success', WORK_COPY.statusFinished],
  trash: ['wp-tag--muted', WORK_COPY.statusInTrash],
} as const;

/**
 * Props for {@link ConvertRecentDrawer}.
 * @example
 * // <ConvertRecentDrawer {...props} />
 */
export interface ConvertRecentDrawerProps {
  open: boolean;
  onClose: () => void;
  items: WorkSession[];
  onOpenItem: (session: WorkSession) => void;
  onOpenHistory: () => void;
}

/**
 * Recent work.
 * @example
 * // <ConvertRecentDrawer open items={[]} … />
 */
export function ConvertRecentDrawer({
  open,
  onClose,
  items,
  onOpenItem,
  onOpenHistory,
}: ConvertRecentDrawerProps) {
  return (
    <WorkDrawer
      open={open}
      onClose={onClose}
      title={WORK_COPY.recentWork}
      testId="convert-recent"
    >
      {items.length === 0 ? (
        <p className="m-0 text-muted-foreground">{WORK_COPY.noRecent}</p>
      ) : null}
      <ul className="wp-list">
        {items.map((session) => {
          const [tone, word] = STATUS_TAG[groupOf(session)];
          const station = stationOf(session.manual_tac);
          return (
            <li key={session.id}>
              <button
                type="button"
                className="wp-li w-full cursor-pointer justify-between text-left text-foreground"
                style={{ minHeight: 'var(--control-height)', boxSizing: 'border-box' }}
                onClick={() => onOpenItem(session)}
                data-testid="convert-recent-item"
              >
                <span>
                  {station ? (
                    <span className="wp-mono">{station}</span>
                  ) : (
                    WORK_COPY.stationFallback
                  )}{' '}
                  · {formatShortWhen(session.updated_at)}
                </span>
                <span className={`wp-tag ${tone}`}>{word}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        className="wp-btn self-start"
        onClick={onOpenHistory}
        data-testid="convert-open-history"
      >
        {WORK_COPY.openHistory}
      </button>
    </WorkDrawer>
  );
}
