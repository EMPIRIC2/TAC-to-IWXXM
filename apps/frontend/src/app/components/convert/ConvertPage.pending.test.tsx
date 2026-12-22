/**
 * Convert takes a report handed over from Live feed, converts it at once and
 * opens Results; History and Live map hand-offs only load the text.
 * [Corpus: fr FR-085 FR-090] [Corpus: tests TC-UIR-220]
 */
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GOOD_METAR, installWorkApi } from '@/test/workApiFake';
import { DRAFT_SAVE_DELAY_MS } from '@/hooks/useConvertDraft';
import {
  clearLocalWorkSessions,
  listLocalWorkSessions,
  resetLocalWorkSessionDbCache,
} from '@/utils/localWorkSessionStore';
import {
  acknowledgeSiteTerms,
  clearPrivacyPreferences,
} from '@/utils/privacyPreferences';
import { withSiteTermsGateStorage } from '@/test/setup';
import { getWorkState, resetWorkStore } from '@/utils/workStore';
import { ConvertPage, type ConvertPageProps } from './ConvertPage';

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), message: vi.fn() },
}));

/** Render the page with a pending report and spies for its callbacks. */
function renderPending(props: Partial<ConvertPageProps>) {
  const callbacks = {
    onRequestLogin: vi.fn(),
    onOpenRule: vi.fn(),
    onNavigate: vi.fn(),
    onPendingTacConsumed: vi.fn(),
  };
  render(<ConvertPage isGuest pendingTac={GOOD_METAR} {...callbacks} {...props} />);
  return callbacks;
}

beforeEach(async () => {
  resetWorkStore();
  resetLocalWorkSessionDbCache();
  await clearLocalWorkSessions();
  clearPrivacyPreferences();
  acknowledgeSiteTerms();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Convert page: handed-over reports', () => {
  it('converts a Live feed report and opens Results', async () => {
    installWorkApi();
    const { onNavigate, onPendingTacConsumed } = renderPending({
      pendingOpensResults: true,
    });
    expect(onPendingTacConsumed).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(onNavigate).toHaveBeenCalledWith('results'));
    expect(getWorkState().reports[0]!.tac).toBe(GOOD_METAR);
    // No extra draft copy is saved after the draft delay.
    await new Promise((resolve) => setTimeout(resolve, DRAFT_SAVE_DELAY_MS + 200));
    const saved = await listLocalWorkSessions();
    expect(saved.items.map((session) => session.status)).toEqual(['finished']);
  });

  it('stays on Convert when the service is unreachable', async () => {
    installWorkApi({ decode: new TypeError('Failed to fetch') });
    const { onNavigate } = renderPending({ pendingOpensResults: true });
    expect(await screen.findByTestId('convert-offline')).toBeInTheDocument();
    // Opposite state: no report was made, so Results is not opened.
    expect(getWorkState().reports).toHaveLength(0);
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('only loads the text when the site terms are not accepted yet', () => {
    const fetchMock = installWorkApi();
    withSiteTermsGateStorage(() => localStorage.clear());
    const { onNavigate } = renderPending({ pendingOpensResults: true });
    expect(screen.getByTestId('tac-editor')).toHaveValue(GOOD_METAR);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('only loads the text for a History or Live map hand-off', () => {
    const fetchMock = installWorkApi();
    const { onNavigate } = renderPending({});
    expect(screen.getByTestId('tac-editor')).toHaveValue(GOOD_METAR);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(onNavigate).not.toHaveBeenCalled();
  });
});
