/**
 * History page: Needs attention, In progress, Finished and Trash, with
 * search, import and export, a 30-day trash, restore and empty trash.
 * Guests keep History in this browser; signed-in operators in the account.
 * [Corpus: ui-style §History] [Corpus: fr FR-088 FR-089] [Corpus: journeys UJ-UIR-203]
 */
import type { WorkSession } from '@metar/shared';
import { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';

import { useHistory, type HistoryStatus } from '@/hooks/useHistory';
import { historyBackend } from '@/utils/historyBackend';
import {
  HISTORY_GROUPS,
  formatTime,
  groupRows,
  searchRows,
  toHistoryRow,
  type HistoryGroupId,
  type HistoryRow,
} from '@/utils/historyRows';
import {
  WORK_COPY,
  attentionTitle,
  emptiedCount,
  importedCount,
} from '@/utils/workPagesCopy';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from '../ui/alert-dialog';
import { WorkIcon } from '../workpages/WorkIcons';
import { HistoryGroupSection, type RowActions } from './HistoryRows';
import {
  importErrorMessage,
  readHistoryFile,
  saveHistoryExport,
} from './historyTransfer';

/**
 * Props for {@link HistoryPage}.
 * @example
 * // <HistoryPage {...props} />
 */
export interface HistoryPageProps {
  accessToken?: string;
  onRequestLogin: () => void;
  onOpenSession: (session: WorkSession) => void;
  onNewConversion: () => void;
  onOpenRule: (code: string) => void;
}

/** First-visit panel with no reports. */
function HistoryEmpty({
  signedIn,
  onNew,
  onImport,
  onSignIn,
}: {
  signedIn: boolean;
  onNew: () => void;
  onImport: () => void;
  onSignIn: () => void;
}) {
  return (
    <section
      aria-labelledby="history-empty-h"
      className="wp-panel wp-edge wp-tone-neutral flex flex-col items-start gap-3"
      style={{ padding: 'calc(40 * var(--px)) calc(24 * var(--px))' }}
      data-testid="history-empty"
    >
      <h2 id="history-empty-h" className="m-0 text-2xl font-semibold leading-[1.3]">
        {WORK_COPY.noReportsTitle}
      </h2>
      <p className="m-0 max-w-[calc(520*var(--px))] text-secondary-text">
        {WORK_COPY.noReportsBody}
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="wp-btn wp-btn--primary" onClick={onNew}>
          {WORK_COPY.convertAReport}
        </button>
        <button
          type="button"
          className="wp-btn"
          onClick={onImport}
          data-testid="history-empty-import"
        >
          {WORK_COPY.importHistory}
        </button>
      </div>
      {signedIn ? null : (
        <p className="wp-small m-0">
          {WORK_COPY.otherDevice}{' '}
          <button
            type="button"
            className="cursor-pointer border-0 bg-transparent p-0 text-link underline"
            onClick={onSignIn}
          >
            {WORK_COPY.signInToSync}
          </button>{' '}
          {WORK_COPY.syncYourHistory}
        </p>
      )}
    </section>
  );
}

/** Banner over the groups when reports failed. */
function AttentionBanner({
  count,
  onOpenLatest,
}: {
  count: number;
  onOpenLatest: () => void;
}) {
  return (
    <section className="wp-panel wp-edge wp-tone-error" data-testid="history-attention">
      <div className="wp-strip wp-strip--tall">
        <div className="wp-strip__text" role="status">
          <h2 className="wp-strip__title">{attentionTitle(count)}</h2>
          <p className="wp-strip__sub">{WORK_COPY.attentionNext}</p>
        </div>
        <button
          type="button"
          className="wp-btn wp-btn--primary"
          onClick={onOpenLatest}
          data-testid="history-open-latest"
        >
          {WORK_COPY.openLatest}
        </button>
      </div>
    </section>
  );
}

/**
 * Line under the History title; it never says history is saved when it is off or failed (ADV-FE-14).
 * @example
 * headSub(false, 'off', null); // 'History is off on this device'
 */
function headSub(
  signedIn: boolean,
  status: HistoryStatus,
  syncedAt: string | null,
): string {
  if (status === 'off') {
    return WORK_COPY.historyOffSub;
  }
  if (status === 'error') {
    return WORK_COPY.historyFailedSub;
  }
  return signedIn
    ? `${WORK_COPY.syncedToAccount} · ${formatTime(syncedAt ?? new Date().toISOString())} UTC`
    : WORK_COPY.savedOnDevice;
}

/** Heading, sync line, search, More and New conversion. */
function HistoryHead(props: {
  signedIn: boolean;
  status: HistoryStatus;
  syncedAt: string | null;
  query: string;
  onQuery: (query: string) => void;
  more: boolean;
  onMore: () => void;
  onSignIn: () => void;
  onNew: () => void;
}) {
  const sub = headSub(props.signedIn, props.status, props.syncedAt);
  return (
    <div className="wp-head">
      <div>
        <h1 id="history-title" className="wp-h1">
          {WORK_COPY.historyTitle}
        </h1>
        <p className="wp-sub1" data-testid="history-sub">
          {sub}
          {props.signedIn ? null : (
            <>
              {' · '}
              <button
                type="button"
                className="cursor-pointer border-0 bg-transparent p-0 text-link underline"
                onClick={props.onSignIn}
              >
                {WORK_COPY.signInToSync}
              </button>
            </>
          )}
        </p>
      </div>
      <div className="wp-head__actions">
        <input
          className="wp-in"
          type="search"
          style={{ width: 'calc(280 * var(--px))' }}
          aria-label={WORK_COPY.searchHistory}
          placeholder={WORK_COPY.searchPlaceholder}
          value={props.query}
          onChange={(event) => props.onQuery(event.target.value)}
          data-testid="history-search"
        />
        <button
          type="button"
          className="wp-btn wp-btn--ghost"
          aria-expanded={props.more}
          onClick={props.onMore}
          data-testid="history-more"
        >
          {WORK_COPY.more}
          <WorkIcon name="chevron" size={14} className="wp-chev" />
        </button>
        <button
          type="button"
          className="wp-btn wp-btn--primary"
          onClick={props.onNew}
          data-testid="history-new"
        >
          {WORK_COPY.newConversion}
        </button>
      </div>
    </div>
  );
}

/** History off or could not load. */
function HistoryNotices({
  status,
  onRetry,
}: {
  status: HistoryStatus;
  onRetry: () => void;
}) {
  if (status === 'off') {
    return (
      <p
        role="status"
        className="wp-panel wp-edge wp-tone-warning m-0 p-4"
        data-testid="history-off"
      >
        {WORK_COPY.historyOff}
      </p>
    );
  }
  if (status === 'error') {
    return (
      <p
        role="alert"
        className="wp-panel wp-edge wp-tone-error m-0 p-4"
        data-testid="history-error"
      >
        {WORK_COPY.historyFailed}{' '}
        <button type="button" className="wp-btn wp-btn--ghost" onClick={onRetry}>
          {WORK_COPY.tryAgain}
        </button>
      </p>
    );
  }
  return null;
}

/** Attention banner, no-match line and the four groups. */
function HistoryGroups(props: {
  groups: Record<HistoryGroupId, HistoryRow[]>;
  query: string;
  open: HistoryGroupId | null;
  onOpen: (group: HistoryGroupId | null) => void;
  selected: string | null;
  onSelect: (id: string | null) => void;
  actions: RowActions;
  onEmptyTrash: () => void;
}) {
  const { groups, query } = props;
  const searching = query.trim() !== '';
  return (
    <>
      {groups.attn.length > 0 ? (
        <AttentionBanner
          count={groups.attn.length}
          onOpenLatest={() => props.actions.onOpen(groups.attn[0]!)}
        />
      ) : null}
      {searching && HISTORY_GROUPS.every((id) => groups[id].length === 0) ? (
        <p className="m-0 text-muted-foreground" data-testid="history-no-matches">
          {WORK_COPY.noMatches}
        </p>
      ) : null}
      <div className="flex flex-col gap-2">
        {HISTORY_GROUPS.map((id) => (
          <HistoryGroupSection
            key={id}
            group={id}
            rows={groups[id]}
            open={props.open === id || (searching && groups[id].length > 0)}
            onToggle={() => props.onOpen(props.open === id ? null : id)}
            selected={props.selected}
            onSelect={props.onSelect}
            actions={props.actions}
            onEmptyTrash={props.onEmptyTrash}
          />
        ))}
      </div>
    </>
  );
}

/**
 * History page.
 * @example
 * // <HistoryPage onRequestLogin={() => {}} onOpenSession={() => {}} onNewConversion={() => {}} onOpenRule={() => {}} />
 */
export function HistoryPage(props: HistoryPageProps) {
  const backend = useMemo(() => historyBackend(props.accessToken), [props.accessToken]);
  const history = useHistory(backend);
  const [query, setQuery] = useState('');
  const [more, setMore] = useState(false);
  const [open, setOpen] = useState<HistoryGroupId | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const rows = useMemo(() => history.sessions.map(toHistoryRow), [history.sessions]);
  const groups = groupRows(searchRows(rows, query));
  const act = (work: () => Promise<unknown>) =>
    void work().catch(() => toast.error(WORK_COPY.historyFailed));
  const actions: RowActions = {
    onOpen: (row) => props.onOpenSession(row.session),
    onTrash: (row) => {
      setSelected(null);
      act(() => history.trash(row.id));
    },
    onRestore: (row) => {
      setSelected(null);
      act(() => history.restore(row.id));
    },
    onOpenRule: props.onOpenRule,
  };
  const importFile = async (file: File) => {
    try {
      toast.success(
        importedCount(await history.importText(await readHistoryFile(file))),
      );
    } catch (error) {
      toast.error(importErrorMessage(error));
    }
  };
  const exportAll = () => act(async () => saveHistoryExport(await history.exportDoc()));
  const emptyTrash = () => {
    setConfirmEmpty(false);
    act(async () => toast.success(emptiedCount(await history.emptyTrash())));
  };
  const isEmpty = history.status === 'ready' && rows.length === 0;

  return (
    <main
      className="wp-page"
      data-testid="history-page"
      aria-labelledby="history-title"
    >
      <HistoryHead
        signedIn={backend.signedIn}
        status={history.status}
        syncedAt={history.syncedAt}
        query={query}
        onQuery={setQuery}
        more={more}
        onMore={() => setMore(!more)}
        onSignIn={props.onRequestLogin}
        onNew={props.onNewConversion}
      />
      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        className="hidden"
        aria-label={WORK_COPY.importHistory}
        data-testid="history-import-input"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) {
            void importFile(file);
          }
        }}
      />
      {more ? (
        <div
          className="wp-panel wp-reveal flex flex-wrap items-center gap-2"
          style={{ padding: 'calc(6 * var(--px)) calc(8 * var(--px))' }}
        >
          <button
            type="button"
            className="wp-btn wp-btn--small"
            onClick={() => fileInput.current?.click()}
            data-testid="history-import"
          >
            {WORK_COPY.import}
          </button>
          <button
            type="button"
            className="wp-btn wp-btn--small"
            onClick={exportAll}
            data-testid="export-sessions"
          >
            {WORK_COPY.export}
          </button>
        </div>
      ) : null}
      <HistoryNotices status={history.status} onRetry={() => void history.reload()} />
      {isEmpty ? (
        <HistoryEmpty
          signedIn={backend.signedIn}
          onNew={props.onNewConversion}
          onImport={() => fileInput.current?.click()}
          onSignIn={props.onRequestLogin}
        />
      ) : null}
      {rows.length > 0 ? (
        <HistoryGroups
          groups={groups}
          query={query}
          open={open}
          onOpen={setOpen}
          selected={selected}
          onSelect={setSelected}
          actions={actions}
          onEmptyTrash={() => setConfirmEmpty(true)}
        />
      ) : null}
      <AlertDialog open={confirmEmpty} onOpenChange={setConfirmEmpty}>
        <AlertDialogContent data-testid="history-empty-trash-confirm">
          <AlertDialogTitle>{WORK_COPY.emptyTrash}</AlertDialogTitle>
          <AlertDialogDescription>{WORK_COPY.emptyTrashConfirm}</AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel>{WORK_COPY.keep}</AlertDialogCancel>
            <AlertDialogAction
              onClick={emptyTrash}
              data-testid="history-empty-trash-yes"
            >
              {WORK_COPY.deleteForGood}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}
