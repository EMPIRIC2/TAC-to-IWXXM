/**
 * Everything the signed-in Dissemination page shows, worked out from the
 * loaded data, the composer state and the heading builder; and the
 * page's actions (save a draft, open a contact form, send preview steps).
 * [Corpus: fr FR-090..FR-097] [Corpus: dissemination-posture]
 */

import { useCallback, useMemo, useRef, useState } from 'react';

import {
  saveDraft,
  type Contact,
  type DraftSummary,
  type StationDefault,
} from '@/utils/disseminationApi';
import { describeError } from '@/utils/disseminationForms';
import {
  buildDraftPayload,
  edisBlocked,
  effectiveValues,
  headingLine,
  overriddenFields,
  pickTopic,
  shownValues,
} from '@/utils/disseminationHeading';
import { DC } from '@/utils/disseminationPageCopy';
import { reportStation } from '@/utils/disseminationReports';
import { recipientFor, sentEntries } from '@/utils/disseminationSteps';
import type { ContactFormRequest } from './DissemAddressBook';
import { useDissemComposer } from './useDissemComposer';
import type { DissemData } from './useDissemData';
import { useDissemHeading, useHeadingCheck } from './useDissemHeading';

/**
 * Draft save result line.
 * @example
 * const _ = true;
 */
export interface DraftMessage {
  /** Error or status. */
  kind: 'error' | 'status';
  /** Text. */
  text: string;
}

/**
 * Put a saved draft first in the list, replacing an older copy.
 *
 * @param drafts - Current list
 * @param saved - Saved draft
 * @returns New list
 * @example
 * const _ = true;
 */
function withDraft(drafts: DraftSummary[], saved: DraftSummary): DraftSummary[] {
  return [saved, ...drafts.filter((draft) => draft.id !== saved.id)];
}

/**
 * Replace or add a station default row.
 *
 * @param rows - Current rows
 * @param saved - Saved row
 * @returns New rows
 * @example
 * const _ = true;
 */
function withDefault(rows: StationDefault[], saved: StationDefault): StationDefault[] {
  const found = rows.some((row) => row.icao === saved.icao);
  return found
    ? rows.map((row) => (row.icao === saved.icao ? saved : row))
    : [...rows, saved];
}

/**
 * Lists the operator can change on the page.
 *
 * @param data - Loaded data
 * @returns Lists and setters
 * @example
 * const _ = true;
 */
function useLists(data: DissemData) {
  const [defaults, setDefaults] = useState(data.defaults);
  const [contacts, setContacts] = useState<Contact[]>(data.contacts);
  const [drafts, setDrafts] = useState(data.drafts);
  const [version, setVersion] = useState(0);
  const onDefaultSaved = useCallback((row: StationDefault) => {
    setDefaults((rows) => withDefault(rows, row));
    setVersion((value) => value + 1);
  }, []);
  return {
    defaults,
    contacts,
    setContacts,
    drafts,
    setDrafts,
    version,
    onDefaultSaved,
  };
}

/**
 * Page model of the signed-in Dissemination page.
 *
 * @param token - Bearer token
 * @param data - Loaded data
 * @param preview - Dev review preview
 * @returns Page model
 * @example
 * const _ = true;
 */
export function useDissemWorkspace(
  token: string,
  data: DissemData,
  preview: 'confirm' | 'sent' | null,
) {
  const lists = useLists(data);
  const composer = useDissemComposer({
    reports: data.reports,
    contacts: data.contacts,
    connected: data.status.sending_connected,
    preview,
  });
  const { state, picked, patch } = composer;
  const [bookOpen, setBookOpen] = useState(false);
  const [contactForm, setContactForm] = useState<ContactFormRequest | null>(null);
  const [saving, setSaving] = useState(false);
  const [draftMessage, setDraftMessage] = useState<DraftMessage | null>(null);
  const [previewAt] = useState(() => new Date().toISOString());
  const draftInFlight = useRef(false);

  const heading = useDissemHeading(token, picked, lists.version);
  const values = useMemo(
    () => effectiveValues(heading.heading, state.edits),
    [heading.heading, state.edits],
  );
  const overrides = overriddenFields(heading.heading, state.edits);
  const checkErrors = useHeadingCheck(token, values, heading.heading !== null);
  const edisContacts = lists.contacts.filter((contact) => contact.channel === 'edis');
  const contact = edisContacts.find((item) => item.id === state.contactId);
  const recipient = recipientFor(state.channel, contact);
  const topic = pickTopic(state.topic, data.topics, picked);
  const blocked = edisBlocked(state.channel, state.format);
  const line = headingLine(values);
  const entries = sentEntries({
    log: data.status.sent_log,
    previewSent: state.send === 'sent' && preview !== null,
    at: previewAt,
    heading: line,
    recipient,
  });
  const stations = picked
    .map((report) => reportStation(report.tac))
    .filter((icao): icao is string => icao !== null);

  const onSaveDraft = async () => {
    // A ref, not state: clicks in the same tick must send one request.
    if (draftInFlight.current) {
      return;
    }
    draftInFlight.current = true;
    setSaving(true);
    setDraftMessage(null);
    const payload = buildDraftPayload({
      reports: picked,
      format: state.format,
      values,
      overrides,
      channel: state.channel,
      contactId: state.contactId,
      topic,
      subject: state.subject,
    });
    try {
      const saved = await saveDraft(token, payload, state.draftId);
      lists.setDrafts((drafts) => withDraft(drafts, saved));
      patch({ draftId: saved.id });
      setDraftMessage({ kind: 'status', text: DC.draftSaved });
    } catch (error) {
      setDraftMessage({ kind: 'error', text: describeError(error).message });
    } finally {
      draftInFlight.current = false;
      setSaving(false);
    }
  };
  const onNewContact = () => {
    setBookOpen(true);
    setContactForm({
      id: null,
      initial: { name: '', channel: 'edis', address: '', products: [] },
    });
  };
  const onSaveContact = (next: Contact[]) => {
    const added = next.find(
      (item) => !lists.contacts.some((old) => old.id === item.id),
    );
    lists.setContacts(next);
    if (added?.channel === 'edis') {
      patch({ contactId: added.id });
    }
  };

  return {
    composer,
    lists,
    heading,
    values,
    overrides,
    checkErrors: checkErrors ?? {},
    shown: shownValues(heading.heading, state.edits),
    edisContacts,
    recipient,
    topic,
    blocked,
    line,
    entries,
    stations,
    saving,
    draftMessage,
    bookOpen,
    setBookOpen,
    contactForm,
    setContactForm,
    onSaveDraft,
    onNewContact,
    onSaveContact,
  };
}
