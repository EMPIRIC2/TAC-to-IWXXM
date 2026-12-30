/**
 * Convert, Results, Breakdown and the menu offer no way to send a report: no
 * Send control and no word about dissemination or WIS2.
 * [Corpus: fr FR-087 FR-108] [Corpus: tests TC-UFB-037]
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { recordedReport } from '@/test/breakdownSamples';
import { GOOD_METAR, installWorkApi } from '@/test/workApiFake';
import { acknowledgeSiteTerms } from '@/utils/privacyPreferences';
import { putReport, resetWorkStore } from '@/utils/workStore';
import App from './App';

/** Open the app at a path. */
function openApp(path: string) {
  window.history.replaceState({}, '', path);
  render(<App />);
}

/** Expect no send control and no channel name on the page. */
function expectNoSend() {
  const controls = [...screen.getAllByRole('button'), ...screen.getAllByRole('link')];
  const names = controls.map(
    (item) => item.getAttribute('aria-label') ?? item.textContent ?? '',
  );
  expect(names.filter((name) => /\bsend\b/i.test(name))).toEqual([]);
  expect(document.body.textContent).not.toMatch(/disseminat|wis ?2/i);
}

beforeEach(() => {
  localStorage.clear();
  resetWorkStore();
  acknowledgeSiteTerms();
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState({}, '', '/');
});

describe('AC1 no way to send', () => {
  it('on Results of a valid report, and in the menu', () => {
    putReport(
      recordedReport('sigmet', {
        validation: {
          state: 'passed',
          xsd: 'passed',
          schematron: 'passed',
          messages: [],
        },
      }),
    );
    openApp('/results');
    expect(screen.getByTestId('results-download-xml')).toBeInTheDocument();
    expectNoSend();
  });

  it('on Breakdown', () => {
    putReport(recordedReport('sigmet'));
    openApp('/breakdown');
    expect(screen.getByTestId('breakdown-panel')).toBeInTheDocument();
    expectNoSend();
  });

  it('on Convert, also when the service is offline', async () => {
    installWorkApi({ decode: new TypeError('Failed to fetch') });
    const user = userEvent.setup();
    openApp('/');
    expectNoSend();
    await user.type(screen.getByTestId('tac-editor'), GOOD_METAR);
    await user.click(screen.getByTestId('convert-button'));
    expect(await screen.findByTestId('convert-offline')).toBeInTheDocument();
    expectNoSend();
  });
});
