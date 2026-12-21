/**
 * Drafts panel: saved bulletin drafts with Open and Delete. Opening a
 * draft fills the three steps again.
 * [Corpus: ui-style] [Corpus: api] [Corpus: fr FR-090..FR-097]
 */

import { useState } from 'react';

import {
  deleteDraft,
  getDraft,
  type Draft,
  type DraftSummary,
} from '@/utils/disseminationApi';
import { countLabel, describeError, shortDate } from '@/utils/disseminationForms';
import { DC } from '@/utils/disseminationPageCopy';
import { Chevron } from '../BetaIcons';
import { BetaTag } from '../BetaPrimitives';
import { DissemDeleteAlert } from './DissemDeleteAlert';
import { MessageLine } from './DissemParts';

/**
 * Props for {@link DissemDrafts}.
 * @example
 * const _ = true;
 */
export interface DissemDraftsProps {
  /** Bearer token. */
  token: string;
  /** Drafts. */
  drafts: DraftSummary[];
  /** Replace the drafts. */
  onDrafts: (drafts: DraftSummary[]) => void;
  /** Fill the steps from a draft. */
  onOpenDraft: (draft: Draft) => void;
}

/**
 * Drafts panel.
 *
 * @param props - See {@link DissemDraftsProps}
 * @example
 * const _ = true;
 */
export function DissemDrafts({
  token,
  drafts,
  onDrafts,
  onOpenDraft,
}: DissemDraftsProps) {
  const [target, setTarget] = useState<DraftSummary | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [message, setMessage] = useState<{
    kind: 'error' | 'status';
    text: string;
  } | null>(null);

  const open = async (draft: DraftSummary) => {
    try {
      onOpenDraft(await getDraft(token, draft.id));
      setMessage({ kind: 'status', text: DC.draftOpened });
    } catch (error) {
      setMessage({ kind: 'error', text: describeError(error).message });
    }
  };
  const confirmDelete = async (draft: DraftSummary) => {
    try {
      await deleteDraft(token, draft.id);
      onDrafts(drafts.filter((item) => item.id !== draft.id));
      setTarget(null);
    } catch (error) {
      setDeleteError(describeError(error).message);
    }
  };

  return (
    <details className="bp-panel bp-edge bp-edge-neutral" data-testid="dissem-drafts">
      <summary className="bp-summary bp-qrow" data-testid="dissem-drafts-toggle">
        <BetaTag tone="neutral" testId="dissem-drafts-count">
          {String(drafts.length)}
        </BetaTag>
        <span className="bp-acc__text">
          <span className="bp-acc__kicker">{DC.drafts}</span>
          <span className="bp-acc__line" data-testid="dissem-drafts-summary">
            {drafts.length > 0
              ? `${countLabel(drafts.length, DC.draftsOne, DC.draftsMany)}.`
              : DC.noDrafts}
          </span>
        </span>
        <Chevron />
      </summary>
      {drafts.length > 0 ? (
        <div className="bp-scroll">
          <table className="bp-t" style={{ minWidth: 'calc(620 * var(--px))' }}>
            <thead>
              <tr>
                <th scope="col" style={{ width: '34%' }}>
                  {DC.draftTitle}
                </th>
                <th scope="col" style={{ width: '30%' }}>
                  {DC.heading}
                </th>
                <th scope="col" style={{ width: '16%' }}>
                  {DC.updated}
                </th>
                <th scope="col" style={{ width: '20%' }}>
                  <span className="bp-sr">{DC.actions}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {drafts.map((draft) => (
                <tr key={draft.id} data-testid={`dissem-draft-${draft.id}`}>
                  <th scope="row" className="bp-th-plain">
                    <bdi data-testid={`dissem-draft-${draft.id}-title`}>
                      {draft.title || DC.untitled}
                    </bdi>
                  </th>
                  <td className="bp-mono">{draft.heading_tac ?? draft.summary}</td>
                  <td>{shortDate(draft.updated_at)}</td>
                  <td>
                    <button
                      type="button"
                      className="bp-linkbtn"
                      onClick={() => void open(draft)}
                      data-testid={`dissem-draft-${draft.id}-open`}
                    >
                      {DC.open}
                      <span className="bp-sr">
                        {' '}
                        <bdi>{draft.title}</bdi>
                      </span>
                    </button>{' '}
                    <button
                      type="button"
                      className="bp-linkbtn"
                      onClick={() => {
                        setDeleteError(null);
                        setTarget(draft);
                      }}
                      data-testid={`dissem-draft-${draft.id}-delete`}
                    >
                      {DC.delete}
                      <span className="bp-sr">
                        {' '}
                        <bdi>{draft.title}</bdi>
                      </span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {message ? (
        <div style={{ padding: 'calc(12 * var(--px)) calc(16 * var(--px))' }}>
          <MessageLine kind={message.kind} testId={`dissem-drafts-${message.kind}`}>
            {message.text}
          </MessageLine>
        </div>
      ) : null}
      <DissemDeleteAlert
        open={target !== null}
        title={DC.deleteDraftHead}
        description={DC.deleteDraftSub}
        name={target ? target.title || DC.untitled : ''}
        onCancel={() => setTarget(null)}
        onConfirm={() => void confirmDelete(target as DraftSummary)}
        error={deleteError}
        testId="dissem-draft-delete"
      />
    </details>
  );
}
