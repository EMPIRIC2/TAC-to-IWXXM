/**
 * Signed-in Dissemination page: the Beta notice, the three bulletin steps,
 * the address book, drafts, the sent log and the confirm dialog.
 * [Corpus: ui-style] [Corpus: fr FR-090..FR-097] [Corpus: dissemination-posture]
 */

import type { AppView } from '@/utils/appRoutes';
import { productCounts, pickSummary, formatLabel } from '@/utils/disseminationReports';
import {
  bulletinText,
  headingSummary,
  isHeadingComplete,
  previewMode,
  wis2Link,
} from '@/utils/disseminationHeading';
import { DC } from '@/utils/disseminationPageCopy';
import { BetaNotice, BetaPageHead } from '../BetaPrimitives';
import { DissemAddressBook } from './DissemAddressBook';
import { DissemConfirmDialog } from './DissemConfirmDialog';
import { DissemDrafts } from './DissemDrafts';
import { DissemSentLog } from './DissemSentLog';
import { DissemStepHeading } from './DissemStepHeading';
import { DissemStepSend } from './DissemStepSend';
import { DissemStepWhat } from './DissemStepWhat';
import type { DissemData } from './useDissemData';
import { useDissemWorkspace } from './useDissemWorkspace';

/**
 * Props for {@link DissemWorkspace}.
 * @example
 * const _ = true;
 */
export interface DissemWorkspaceProps {
  /** Bearer token. */
  token: string;
  /** Loaded data. */
  data: DissemData;
  /** Open a page without a reload. */
  onNavigate: (view: AppView) => void;
}

/**
 * Signed-in page body.
 *
 * @param props.token - Bearer token
 * @param props.data - Loaded data
 * @param props.onNavigate - Open a page without a reload
 * @example
 * const _ = true;
 */
export function DissemWorkspace({ token, data, onNavigate }: DissemWorkspaceProps) {
  const preview = previewMode(window.location.search, import.meta.env.DEV);
  const w = useDissemWorkspace(token, data, preview);
  const { composer, lists, values } = w;
  const { state, patch, picked } = composer;
  const text = bulletinText(values, picked);
  const send = state.send;
  return (
    <>
      <BetaPageHead pageId="dissem" title={DC.title} beta={send === 'none'} />
      {send === 'none' ? (
        <BetaNotice
          pageId="dissem"
          summary={DC.noticeSummary}
          worksNow={DC.worksNow}
          notYet={DC.notYet}
          onNavigate={onNavigate}
        />
      ) : null}
      <div className="bp-stack" data-testid="dissem-steps">
        <DissemStepWhat
          step={state.step}
          summary={pickSummary(picked, state.format)}
          reports={composer.reports}
          picked={state.picked}
          format={state.format}
          pickError={state.pickError}
          onOpen={() => patch({ step: 1 })}
          onToggle={composer.togglePick}
          onFormat={(format) => patch({ format })}
          onNext={composer.next1}
          onNavigate={onNavigate}
        />
        <DissemStepHeading
          step={state.step}
          summary={headingSummary(values, w.overrides.length)}
          complete={isHeadingComplete(values)}
          values={values}
          shown={w.shown}
          overrides={w.overrides}
          errors={w.checkErrors}
          loading={w.heading.loading}
          error={w.heading.error}
          defaults={{
            token,
            rows: lists.defaults,
            stations: w.stations,
            onSaved: lists.onDefaultSaved,
          }}
          onOpen={() => patch({ step: 2 })}
          onEdit={composer.setEdit}
          onReset={() => patch({ edits: {} })}
          onNext={() => patch({ step: 3 })}
        />
        <DissemStepSend
          step={state.step}
          summary={state.channel === 'wis2' ? DC.sum3Wis2 : DC.edisName}
          channel={state.channel}
          send={send}
          blocked={w.blocked}
          saving={w.saving}
          draftMessage={w.draftMessage}
          latest={w.entries[0] ?? null}
          wis2={{
            topic: w.topic,
            topics: data.topics,
            onTopic: (topic) => patch({ topic }),
            station: w.heading.heading?.station ?? null,
            link: wis2Link(values, w.topic, state.format, picked),
            connected: data.status.sending_connected,
            routeNote: DC.routeNote,
            onNavigate,
          }}
          edis={{
            contacts: w.edisContacts,
            contactId: state.contactId,
            onContact: (contactId) => patch({ contactId }),
            onNewContact: w.onNewContact,
            subject: state.subject,
            onSubject: (subject) => patch({ subject }),
            text,
            blocked: w.blocked,
          }}
          onOpen={() => patch({ step: 3 })}
          onChannel={(channel) => patch({ channel })}
          onSaveDraft={() => void w.onSaveDraft()}
          onAskSend={() => patch({ send: 'confirm' })}
          onAnother={() => patch({ send: 'ready' })}
          onCorrection={() =>
            patch({ send: 'ready', step: 2, edits: { ...state.edits, bbb: 'CCA' } })
          }
        />
      </div>
      <div className="bp-stack">
        <DissemAddressBook
          token={token}
          contacts={lists.contacts}
          onContacts={w.onSaveContact}
          open={w.bookOpen}
          onOpen={w.setBookOpen}
          form={w.contactForm}
          onForm={w.setContactForm}
        />
        <DissemDrafts
          token={token}
          drafts={lists.drafts}
          onDrafts={lists.setDrafts}
          onOpenDraft={composer.openDraft}
        />
        <DissemSentLog entries={w.entries} />
      </div>
      <DissemConfirmDialog
        open={send === 'confirm'}
        onCancel={() => patch({ send: 'ready' })}
        onSend={() => patch({ send: preview ? 'sent' : 'ready' })}
        heading={w.line}
        report={
          picked.length > 0
            ? `${productCounts(picked)} · ${formatLabel(state.format)}`
            : DC.noReportChosen
        }
        passed={
          picked.length > 0 ? composer.pickedRows.every((row) => row.passed) : null
        }
        via={w.recipient.via}
        to={w.recipient.to}
        text={text}
      />
    </>
  );
}
