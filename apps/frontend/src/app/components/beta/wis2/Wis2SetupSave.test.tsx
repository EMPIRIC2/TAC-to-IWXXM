/**
 * WIS2 setup page: editing, inline checks, Save and save errors.
 * [Corpus: tests] [Corpus: fr FR-097] [Corpus: api]
 */

import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { emptyWis2Setup, makeWis2Setup } from '@/test/wis2SetupFixtures';
import { BetaApiError } from '@/utils/betaApi';
import { fetchWis2Setup, saveWis2Setup, type Wis2Setup } from '@/utils/wis2SetupApi';
import { WIS2_TEXT } from '@/utils/wis2SetupCopy';
import { Wis2SetupPage } from './Wis2SetupPage';

vi.mock('@/utils/wis2SetupApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/wis2SetupApi')>()),
  fetchWis2Setup: vi.fn(),
  saveWis2Setup: vi.fn(),
}));

const fetchMock = vi.mocked(fetchWis2Setup);
const saveMock = vi.mocked(saveWis2Setup);

/**
 * Render the page signed in with a setup.
 *
 * @param setup - Saved setup
 */
async function renderReady(setup: Wis2Setup = makeWis2Setup()) {
  fetchMock.mockResolvedValue(setup);
  render(<Wis2SetupPage onNavigate={vi.fn()} accessToken="tok" />);
  await screen.findByTestId('wis2-verdict');
}

beforeEach(() => {
  fetchMock.mockReset();
  saveMock.mockReset();
});

describe('Wis2SetupPage save', () => {
  it('enables Save only after a change and saves the edit', async () => {
    const user = userEvent.setup();
    await renderReady(emptyWis2Setup());
    const save = screen.getByTestId('wis2-save');
    expect(save).toBeDisabled();
    await user.type(screen.getByTestId('wis2-centre-name'), 'Met');
    await user.type(screen.getByTestId('wis2-country'), 'Belize');
    await user.type(screen.getByTestId('wis2-centre-id'), 'bz-met');
    await user.type(screen.getByTestId('wis2-contact-email'), 'a@b.org');
    await user.click(screen.getByTestId('wis2-step-3-toggle'));
    await user.click(screen.getByTestId('wis2-product-taf'));
    await user.selectOptions(screen.getByTestId('wis2-format'), 'tac');
    await user.click(screen.getByTestId('wis2-step-4-toggle'));
    await user.type(screen.getByTestId('wis2-catalogue-title'), 'Reports');
    await user.type(screen.getByTestId('wis2-catalogue-description'), 'TAF');
    expect(save).toBeEnabled();
    let resolve: (setup: Wis2Setup) => void = () => undefined;
    saveMock.mockReturnValue(new Promise((r) => (resolve = r)));
    await user.click(save);
    expect(save).toHaveTextContent(WIS2_TEXT.saving);
    expect(save).toBeDisabled();
    await user.type(screen.getByTestId('wis2-catalogue-description'), 'x');
    expect(save).toHaveTextContent(WIS2_TEXT.saving);
    expect(saveMock).toHaveBeenCalledWith('tok', {
      centre_name: 'Met',
      country: 'Belize',
      centre_id: 'bz-met',
      contact_email: 'a@b.org',
      publish: { products: ['taf'], format: 'tac', stations: 'all' },
      catalogue: { title: 'Reports', data_policy: 'recommended', description: 'TAF' },
    });
    await act(async () =>
      resolve(makeWis2Setup({ updated_at: '2026-12-18T09:05:00Z' })),
    );
    expect(screen.getByTestId('wis2-save-status')).toHaveTextContent(
      'Saved. Last saved 09:05 UTC',
    );
    expect(screen.getByTestId('wis2-save-status')).toHaveAttribute('role', 'status');
    expect(save).toBeDisabled();
    await user.type(screen.getByTestId('wis2-catalogue-title'), 'x');
    expect(screen.getByTestId('wis2-save-status')).toHaveTextContent(
      'Last saved 09:05 UTC',
    );
    expect(screen.getByTestId('wis2-save-status')).not.toHaveTextContent('Saved.');
  });

  it.each([
    [new BetaApiError(401, 'x'), WIS2_TEXT.error401],
    [new BetaApiError(413, 'x'), WIS2_TEXT.error413],
    [
      new BetaApiError(422, 'Extra key.'),
      'The service did not accept these details: Extra key.',
    ],
    [new BetaApiError(0, 'x'), WIS2_TEXT.errorSave],
  ])('shows a save error in words (%s)', async (error, text) => {
    const user = userEvent.setup();
    await renderReady();
    saveMock.mockRejectedValue(error);
    await user.click(screen.getByTestId('wis2-step-1-toggle'));
    await user.type(screen.getByTestId('wis2-centre-name'), 'x');
    await user.click(screen.getByTestId('wis2-save'));
    expect(await screen.findByTestId('wis2-save-error')).toHaveTextContent(text);
    expect(screen.getByTestId('wis2-save-error')).toHaveAttribute('role', 'alert');
  });
});

describe('Wis2SetupPage checks', () => {
  it('shows an inline centre-id error after the field is left', async () => {
    const user = userEvent.setup();
    await renderReady(emptyWis2Setup());
    const id = screen.getByTestId('wis2-centre-id');
    await user.type(id, 'Bad Id');
    expect(screen.queryByTestId('wis2-centre-id-error')).toBeNull();
    await user.tab();
    expect(screen.getByTestId('wis2-centre-id-error')).toHaveTextContent(
      WIS2_TEXT.badCentreId,
    );
    expect(id).toHaveAttribute('aria-invalid', 'true');
    expect(id).toHaveAttribute(
      'aria-describedby',
      'wis2-centre-id-hint wis2-centre-id-err',
    );
    await user.clear(id);
    expect(screen.queryByTestId('wis2-centre-id-error')).toBeNull();
  });

  it('blocks Save and focuses the first invalid field in its step', async () => {
    const user = userEvent.setup();
    await renderReady(emptyWis2Setup());
    await user.type(screen.getByTestId('wis2-contact-email'), 'nope');
    await user.click(screen.getByTestId('wis2-step-4-toggle'));
    await user.click(screen.getByTestId('wis2-save'));
    expect(saveMock).not.toHaveBeenCalled();
    expect(screen.getByTestId('wis2-step-1-toggle')).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByTestId('wis2-contact-email')).toHaveFocus();
    expect(screen.getByTestId('wis2-contact-email-error')).toHaveTextContent(
      WIS2_TEXT.badEmail,
    );
    expect(screen.getByTestId('wis2-contact-email')).toHaveAttribute(
      'aria-describedby',
      'wis2-contact-email-hint wis2-contact-email-err',
    );
  });

  it('checks the chosen station list', async () => {
    const user = userEvent.setup();
    await renderReady(emptyWis2Setup());
    await user.click(screen.getByTestId('wis2-step-3-toggle'));
    expect(screen.queryByTestId('wis2-station-list')).toBeNull();
    await user.selectOptions(screen.getByTestId('wis2-stations'), 'choose');
    const list = screen.getByTestId('wis2-station-list');
    expect(list).toHaveAttribute('aria-describedby', 'wis2-station-list-hint');
    await user.click(screen.getByTestId('wis2-save'));
    expect(list).toHaveFocus();
    expect(screen.getByTestId('wis2-station-list-error')).toHaveTextContent(
      WIS2_TEXT.stationsEmpty,
    );
    expect(list).toHaveAttribute('aria-invalid', 'true');
    await user.type(list, 'ttpp 1X');
    await user.tab();
    expect(screen.getByTestId('wis2-station-list-error')).toHaveTextContent(
      'Not an ICAO code: 1X.',
    );
    await user.clear(list);
    await user.type(list, 'ttpp');
    expect(screen.queryByTestId('wis2-station-list-error')).toBeNull();
    saveMock.mockResolvedValue(makeWis2Setup());
    await user.click(screen.getByTestId('wis2-save'));
    expect(saveMock.mock.calls[0]?.[1].publish.stations).toEqual(['TTPP']);
  });
});
