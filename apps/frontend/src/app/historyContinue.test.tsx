/**
 * Continue on History goes on with the same draft: no second copy is saved.
 * [Corpus: fr FR-088] [Corpus: journeys UJ-UIR-201]
 */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DRAFT_SAVE_DELAY_MS } from '@/hooks/useConvertDraft';
import { installWorkApi } from '@/test/workApiFake';
import { sampleReport } from '@/test/workSamples';
import { draftPayload, reportPayload } from '@/utils/historyBackend';
import {
  clearLocalWorkSessions,
  createLocalWorkSession,
  listLocalWorkSessions,
  resetLocalWorkSessionDbCache,
} from '@/utils/localWorkSessionStore';
import { getWorkState, resetWorkStore } from '@/utils/workStore';
import App from './App';

/** Open the only item of a History group in Convert. */
async function openFromHistory(group: 'prog' | 'done') {
  const user = userEvent.setup();
  window.history.replaceState({}, '', '/history');
  render(<App />);
  await user.click(await screen.findByTestId(`history-group-${group}-toggle`));
  await user.click(screen.getByTestId('history-row-toggle'));
  await user.click(screen.getByTestId('history-open'));
  return user;
}

/** Wait until a planned draft save has run. */
const afterDraftSave = () =>
  new Promise((resolve) => setTimeout(resolve, DRAFT_SAVE_DELAY_MS + 200));

beforeEach(async () => {
  resetWorkStore();
  resetLocalWorkSessionDbCache();
  await clearLocalWorkSessions();
  installWorkApi();
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState({}, '', '/');
});

describe('History: Continue and Open in Convert', () => {
  it('goes on with the same draft, also after an edit', async () => {
    const draft = await createLocalWorkSession(
      draftPayload('METAR TBPB 111800Z', 'METAR'),
    );
    const user = await openFromHistory('prog');
    expect(screen.getByTestId('tac-editor')).toHaveValue('METAR TBPB 111800Z');
    await afterDraftSave();
    expect((await listLocalWorkSessions()).items).toEqual([draft]);

    await user.type(screen.getByTestId('tac-editor'), '=');
    await waitFor(
      async () =>
        expect((await listLocalWorkSessions()).items[0]!.manual_tac).toBe(
          'METAR TBPB 111800Z=',
        ),
      { timeout: DRAFT_SAVE_DELAY_MS * 3 },
    );
    const { items } = await listLocalWorkSessions();
    expect(items.map((item) => item.id)).toEqual([draft.id]);
  });

  it('opens a finished report without saving a draft of it', async () => {
    await createLocalWorkSession(reportPayload(sampleReport('a')));
    await openFromHistory('done');
    await afterDraftSave();
    expect((await listLocalWorkSessions()).items).toHaveLength(1);
    expect(getWorkState().draftSessionId).toBeNull();
  });
});
