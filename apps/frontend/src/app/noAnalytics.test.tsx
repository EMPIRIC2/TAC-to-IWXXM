/**
 * TC-UFB-089 — no page asks about analytics or has a switch for it.
 * [Corpus: tests TC-UFB-089] [Corpus: ui-style §Convert]
 */
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { recordedReport } from '@/test/breakdownSamples';
import { installWorkApi } from '@/test/workApiFake';
import { putReport, resetWorkStore } from '@/utils/workStore';
import App from './App';

beforeEach(() => {
  localStorage.clear();
  resetWorkStore();
  installWorkApi();
  putReport(recordedReport('sigmet'));
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState({}, '', '/');
});

it.each([
  ['/', 'Convert'],
  ['/results', 'Results'],
  ['/breakdown', 'Breakdown'],
  ['/privacy', 'Privacy'],
  ['/preferences', 'Preferences'],
])('AC2 %s has no analytics banner and no analytics switch', async (path, title) => {
  window.history.replaceState({}, '', path);
  render(<App />);
  expect(
    await screen.findByRole('heading', { level: 1, name: new RegExp(`^${title}`) }),
  ).toBeInTheDocument();
  const controls = [
    'button',
    'switch',
    'checkbox',
    'radio',
    'dialog',
    'region',
  ].flatMap((role) => screen.queryAllByRole(role));
  const words = controls.map(
    (item) =>
      `${item.getAttribute('aria-label')} ${item.closest('label')?.textContent}`,
  );
  expect(words.filter((text) => /analytic|cookie|tracking/i.test(text))).toEqual([]);
  // Only the plain statement that there are none.
  const said = document.body.textContent?.match(/[^.]*analytics[^.]*/gi) ?? [];
  expect(said.filter((text) => !/\bno usage analytics$/i.test(text))).toEqual([]);
});
