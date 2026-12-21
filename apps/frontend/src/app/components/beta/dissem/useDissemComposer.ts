/**
 * State of the three bulletin steps: chosen reports and format, heading
 * overrides, channel and recipient, the opened draft and the send state.
 * The send state stays `none` while sending is not connected; the confirm
 * and sent states are reachable only when the API says sending is
 * connected, or in a dev-build review preview.
 * [Corpus: fr FR-090..FR-097] [Corpus: dissemination-posture]
 */

import { useCallback, useMemo, useState } from 'react';

import type {
  Contact,
  DissemChannel,
  DissemFormat,
  DissemReport,
  Draft,
  HeadingField,
} from '@/utils/disseminationApi';
import { restoreDraft } from '@/utils/disseminationDraftRestore';
import type { HeadingEdits, SendState } from '@/utils/disseminationHeading';
import type { PickReport } from '@/utils/disseminationReports';

/**
 * Step number.
 * @example
 * const _ = true;
 */
export type DissemStep = 1 | 2 | 3;

/**
 * Composer state.
 * @example
 * const _ = true;
 */
export interface ComposerState {
  /** Open step. */
  step: DissemStep;
  /** Chosen row ids. */
  picked: string[];
  /** Rows restored from a draft that History no longer has. */
  extra: PickReport[];
  /** Format. */
  format: DissemFormat;
  /** Heading values the operator typed. */
  edits: HeadingEdits;
  /** Channel. */
  channel: DissemChannel;
  /** EDIS contact. */
  contactId: string | null;
  /** WIS2 topic, or null for the default. */
  topic: string | null;
  /** EDIS subject. */
  subject: string;
  /** Opened draft. */
  draftId: string | null;
  /** Send state. */
  send: SendState;
  /** Whether "Next" was pressed with no report chosen. */
  pickError: boolean;
}

/**
 * Inputs of the composer.
 * @example
 * const _ = true;
 */
export interface ComposerInit {
  /** Report rows. */
  reports: PickReport[];
  /** Address book. */
  contacts: Contact[];
  /** Whether sending is connected. */
  connected: boolean;
  /** Dev review preview. */
  preview: 'confirm' | 'sent' | null;
}

/**
 * First send state.
 *
 * @param init - Composer inputs
 * @returns Send state
 * @example
 * const _ = true;
 */
function initialSend(init: ComposerInit): SendState {
  if (init.preview) {
    return init.preview;
  }
  return init.connected ? 'ready' : 'none';
}

/**
 * First composer state.
 *
 * @param init - Composer inputs
 * @returns State
 * @example
 * const _ = true;
 */
function initialState(init: ComposerInit): ComposerState {
  const firstEdis = init.contacts.find((contact) => contact.channel === 'edis');
  const first = init.reports[0];
  return {
    step: init.preview ? 3 : 1,
    picked: first ? [first.id] : [],
    extra: [],
    format: 'tac',
    edits: {},
    channel: init.preview ? 'edis' : 'wis2',
    contactId: firstEdis ? firstEdis.id : null,
    topic: null,
    subject: '',
    draftId: null,
    send: initialSend(init),
    pickError: false,
  };
}

/**
 * Composer state and actions.
 * @example
 * const _ = true;
 */
export interface Composer {
  /** State. */
  state: ComposerState;
  /** All report rows. */
  reports: PickReport[];
  /** Chosen reports. */
  picked: DissemReport[];
  /** Chosen rows. */
  pickedRows: PickReport[];
  /** Change some fields. */
  patch: (changes: Partial<ComposerState>) => void;
  /** Choose or unchoose a report. */
  togglePick: (id: string) => void;
  /** Go to step 2 when a report is chosen. */
  next1: () => void;
  /** Set one heading value. */
  setEdit: (field: HeadingField, value: string) => void;
  /** Open a draft. */
  openDraft: (draft: Draft) => void;
}

/**
 * Composer state for the signed-in page.
 *
 * @param init - Composer inputs
 * @returns Composer
 * @example
 * const _ = true;
 */
export function useDissemComposer(init: ComposerInit): Composer {
  const [state, setState] = useState<ComposerState>(() => initialState(init));
  const source = init.reports;
  const patch = useCallback((changes: Partial<ComposerState>) => {
    setState((prev) => ({ ...prev, ...changes }));
  }, []);
  const reports = useMemo(() => [...source, ...state.extra], [source, state.extra]);
  const pickedRows = useMemo(
    () => reports.filter((row) => state.picked.includes(row.id)),
    [reports, state.picked],
  );
  const picked = useMemo(
    () => pickedRows.map(({ product, tac }) => ({ product, tac })),
    [pickedRows],
  );
  const togglePick = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      pickError: false,
      picked: prev.picked.includes(id)
        ? prev.picked.filter((item) => item !== id)
        : [...prev.picked, id],
    }));
  }, []);
  const next1 = useCallback(() => {
    setState((prev) =>
      prev.picked.length > 0
        ? { ...prev, step: 2, pickError: false }
        : { ...prev, pickError: true },
    );
  }, []);
  const setEdit = useCallback((field: HeadingField, value: string) => {
    setState((prev) => ({ ...prev, edits: { ...prev.edits, [field]: value } }));
  }, []);
  const openDraft = useCallback(
    (draft: Draft) => setState((prev) => ({ ...prev, ...restoreDraft(draft, source) })),
    [source],
  );
  return {
    state,
    reports,
    picked,
    pickedRows,
    patch,
    togglePick,
    next1,
    setEdit,
    openDraft,
  };
}
