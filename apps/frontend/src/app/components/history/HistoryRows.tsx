/**
 * History group sections and report rows.
 * [Corpus: ui-style §History] [Corpus: fr FR-088 FR-089]
 */
import type { HistoryGroupId, HistoryRow } from '@/utils/historyRows';
import { WORK_COPY, groupHint, purgesOn } from '@/utils/workPagesCopy';
import { WorkAccordion } from '../workpages/WorkAccordion';
import { Chevron } from '../workpages/WorkIcons';
import { GROUP_LOOK } from './historyLook';

/**
 * Row actions the page handles.
 * @example
 * // <HistoryGroupSection actions={actions} … />
 */
export interface RowActions {
  onOpen: (row: HistoryRow) => void;
  onTrash: (row: HistoryRow) => void;
  onRestore: (row: HistoryRow) => void;
  onOpenRule: (code: string) => void;
}

/** Details of an open row. */
function RowDetail({ row, actions }: { row: HistoryRow; actions: RowActions }) {
  const trashed = row.group === 'trash';
  return (
    <div className="wp-hdet wp-reveal" data-testid="history-row-detail">
      <div>
        <span className="wp-lbl">{WORK_COPY.rawTacLabel}</span>
        <p className="wp-raw wp-raw--card m-0">{row.tac}</p>
      </div>
      <div className="flex flex-col gap-3">
        {row.failed && row.code ? (
          <div>
            <span className="wp-lbl">{WORK_COPY.firstNote}</span>
            <div className="wp-note-card wp-note-card--error">
              <button
                type="button"
                className="wp-mono cursor-pointer border-0 bg-transparent p-0 font-semibold text-link underline"
                onClick={() => actions.onOpenRule(row.code)}
              >
                {row.code}
              </button>
              <p className="mt-1 mb-0">{row.what}</p>
            </div>
          </div>
        ) : null}
        {trashed && row.purgeDate ? (
          <p className="wp-small m-0">{purgesOn(row.purgeDate)}</p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {trashed ? (
            <button
              type="button"
              className="wp-btn wp-btn--primary"
              onClick={() => actions.onRestore(row)}
              data-testid="history-restore"
            >
              {WORK_COPY.restore}
            </button>
          ) : (
            <>
              <button
                type="button"
                className="wp-btn wp-btn--primary"
                onClick={() => actions.onOpen(row)}
                data-testid="history-open"
              >
                {row.group === 'prog' ? WORK_COPY.continue : WORK_COPY.openInConvert}
              </button>
              <button
                type="button"
                className="wp-btn"
                onClick={() => actions.onTrash(row)}
                data-testid="history-trash"
              >
                {WORK_COPY.moveToTrash}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * One report row and, when open, its details.
 * @example
 * // <HistoryRowItem row={row} open={false} onPick={() => {}} actions={actions} />
 */
export function HistoryRowItem({
  row,
  open,
  onPick,
  actions,
}: {
  row: HistoryRow;
  open: boolean;
  onPick: () => void;
  actions: RowActions;
}) {
  return (
    <div data-testid="history-row" data-group={row.group}>
      <button
        type="button"
        className="wp-hrow"
        aria-expanded={open}
        onClick={onPick}
        data-testid="history-row-toggle"
      >
        <span>
          <span className="wp-mono block font-semibold">{row.station}</span>
          <span className="wp-small">{row.when}</span>
        </span>
        <span>
          {row.code ? (
            <>
              <span
                className="wp-mono font-semibold"
                style={{ fontSize: '0.875rem', color: 'var(--error-text)' }}
              >
                {row.code}
              </span>{' '}
            </>
          ) : null}
          <span>{row.what}</span>
        </span>
        <Chevron />
      </button>
      {open ? <RowDetail row={row} actions={actions} /> : null}
    </div>
  );
}

/**
 * Props for {@link HistoryGroupSection}.
 * @example
 * // <HistoryGroupSection {...props} />
 */
export interface HistoryGroupSectionProps {
  group: HistoryGroupId;
  rows: HistoryRow[];
  open: boolean;
  onToggle: () => void;
  selected: string | null;
  onSelect: (id: string | null) => void;
  actions: RowActions;
  onEmptyTrash: () => void;
}

/**
 * One History group.
 * @example
 * // <HistoryGroupSection group="attn" rows={[]} … />
 */
export function HistoryGroupSection(props: HistoryGroupSectionProps) {
  const { group, rows } = props;
  const look = GROUP_LOOK[group];
  return (
    <section
      className={`wp-panel wp-edge ${look.tone}`}
      data-testid={`history-group-${group}`}
    >
      <WorkAccordion
        id={`history-${group}`}
        as="h2"
        open={props.open}
        onToggle={props.onToggle}
        tag={
          <span className={`wp-tag ${rows.length ? look.tag : 'wp-tag--quiet'}`}>
            {rows.length}
          </span>
        }
        label={look.label}
        answer={groupHint(group, rows.length)}
        testId={`history-group-${group}-toggle`}
      >
        {rows.map((row) => (
          <HistoryRowItem
            key={row.id}
            row={row}
            open={props.selected === row.id}
            onPick={() => props.onSelect(props.selected === row.id ? null : row.id)}
            actions={props.actions}
          />
        ))}
        {rows.length === 0 ? <p className="wp-empty">{look.empty}</p> : null}
        {group === 'trash' && rows.length > 0 ? (
          <div className="border-t border-rule px-4 py-3">
            <button
              type="button"
              className="wp-btn"
              onClick={props.onEmptyTrash}
              data-testid="history-empty-trash"
            >
              {WORK_COPY.emptyTrash}
            </button>
          </div>
        ) : null}
      </WorkAccordion>
    </section>
  );
}
