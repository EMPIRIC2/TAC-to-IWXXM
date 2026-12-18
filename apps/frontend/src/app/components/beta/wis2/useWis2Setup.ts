/**
 * Load and save state of the WIS2 setup page: the saved setup, the draft the
 * operator edits, and the save result.
 * [Corpus: fr FR-097] [Corpus: api]
 */

import { useCallback, useEffect, useState } from 'react';

import { isAbortError } from '@/utils/betaApi';
import { fetchWis2Setup, saveWis2Setup, type Wis2Setup } from '@/utils/wis2SetupApi';
import { draftFromSetup, draftToEdit, type Wis2Draft } from '@/utils/wis2SetupForm';
import { loadErrorText, saveErrorText } from '@/utils/wis2SetupSteps';

/**
 * Load result.
 * @example
 * const _ = true;
 */
export type Wis2Load =
  | { phase: 'loading' }
  | { phase: 'error'; message: string }
  | { phase: 'ready'; setup: Wis2Setup; saved: Wis2Draft };

/**
 * Save result.
 * @example
 * const _ = true;
 */
export type Wis2Save =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'saved' }
  | { kind: 'error'; message: string };

/**
 * What {@link useWis2Setup} gives the page.
 * @example
 * const _ = true;
 */
export interface Wis2SetupState {
  /** Load result. */
  load: Wis2Load;
  /** Draft, once loaded. */
  draft: Wis2Draft | null;
  /** Save result. */
  save: Wis2Save;
  /** Change the draft. */
  update: (patch: Partial<Wis2Draft>) => void;
  /** Load again after an error. */
  retry: () => void;
  /** Save a checked draft. */
  submit: (draft: Wis2Draft) => void;
}

/**
 * Load the setup for a signed-in operator and save changes. The page
 * mounts a new instance per token, so a token change loads again.
 *
 * @param token - Bearer token
 * @returns Page state
 * @example
 * const _ = true;
 */
export function useWis2Setup(token: string): Wis2SetupState {
  const [load, setLoad] = useState<Wis2Load>({ phase: 'loading' });
  const [draft, setDraft] = useState<Wis2Draft | null>(null);
  const [save, setSave] = useState<Wis2Save>({ kind: 'idle' });
  const [attempt, setAttempt] = useState(0);

  const accept = useCallback((setup: Wis2Setup) => {
    const saved = draftFromSetup(setup);
    setLoad({ phase: 'ready', setup, saved });
    setDraft(saved);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchWis2Setup(token, controller.signal).then(accept, (error: unknown) => {
      if (!isAbortError(error)) {
        setLoad({ phase: 'error', message: loadErrorText(error) });
      }
    });
    return () => controller.abort();
  }, [token, attempt, accept]);

  const update = useCallback((patch: Partial<Wis2Draft>) => {
    // The page calls update only once the draft has loaded.
    setDraft((current) => ({ ...(current as Wis2Draft), ...patch }));
    setSave((current) => (current.kind === 'saving' ? current : { kind: 'idle' }));
  }, []);

  const retry = useCallback(() => {
    setLoad({ phase: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  const submit = useCallback(
    (checked: Wis2Draft) => {
      setSave({ kind: 'saving' });
      saveWis2Setup(token, draftToEdit(checked)).then(
        (setup) => {
          accept(setup);
          setSave({ kind: 'saved' });
        },
        (error: unknown) => setSave({ kind: 'error', message: saveErrorText(error) }),
      );
    },
    [token, accept],
  );

  return { load, draft, save, update, retry, submit };
}
