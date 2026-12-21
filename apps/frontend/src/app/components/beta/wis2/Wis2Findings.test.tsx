/**
 * Regression tests for the adversarial and e2e findings on the WIS2 setup
 * page (H1, L1, L13). Each test name starts with the finding id.
 * [Corpus: tests] [Corpus: ui-style §Dialogs]
 */

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { emptyWis2Setup, makeWis2Setup } from '@/test/wis2SetupFixtures';
import { fetchWis2Setup, type Wis2Setup } from '@/utils/wis2SetupApi';
import { Wis2SetupPage } from './Wis2SetupPage';

vi.mock('@/utils/wis2SetupApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/wis2SetupApi')>()),
  fetchWis2Setup: vi.fn(),
  saveWis2Setup: vi.fn(),
}));

const fetchMock = vi.mocked(fetchWis2Setup);

/**
 * Render the page signed in with a setup.
 *
 * @param setup - Saved setup
 * @returns User event
 */
async function renderReady(setup: Wis2Setup = makeWis2Setup()) {
  fetchMock.mockResolvedValue(setup);
  const user = userEvent.setup();
  render(<Wis2SetupPage onNavigate={vi.fn()} accessToken="tok" />);
  await screen.findByTestId('wis2-verdict');
  return user;
}

describe('WIS2 setup findings', () => {
  beforeEach(() => fetchMock.mockReset());

  it('H1: the leave-site alert focuses Stay and keeps Tab inside', async () => {
    const user = await renderReady();
    const opener = screen.getByTestId('wis2-open-website');
    await user.click(opener);
    const dialog = screen.getByRole('alertdialog');
    await waitFor(() => expect(screen.getByTestId('wis2-leave-stay')).toHaveFocus());
    for (let i = 0; i < 4; i += 1) {
      await user.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it('L1: Go to step 1 focuses the first field of step 1', async () => {
    const user = await renderReady(emptyWis2Setup());
    await user.click(screen.getByTestId('wis2-verdict-go'));
    expect(screen.getByTestId('wis2-centre-name')).toHaveFocus();
  });

  it('L1: Go to step 2 opens it and focuses its heading when it has no field', async () => {
    const user = await renderReady();
    await user.click(screen.getByTestId('wis2-step-2-toggle'));
    await user.click(screen.getByTestId('wis2-verdict-go'));
    const toggle = screen.getByTestId('wis2-step-2-toggle');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveFocus();
  });

  it('L13: step summary lines with user text sit in bdi', async () => {
    await renderReady(
      makeWis2Setup({
        country: 'T\u202Eobago',
        catalogue: {
          title: 'Cat\u202Ealogue',
          data_policy: 'recommended',
          description: 'x',
        },
        steps: {
          centre: 'done',
          connection: 'not_connected',
          publish: 'done',
          catalogue: 'done',
        },
      }),
    );
    const line1 = screen.getByTestId('wis2-step-1-line');
    expect(line1.tagName).toBe('BDI');
    expect(line1).toHaveTextContent('T\u202Eobago');
    expect(screen.getByTestId('wis2-step-4-line').tagName).toBe('BDI');
  });

  it('20: the step 3 topics hint has one space before the confirm marker', async () => {
    const user = await renderReady();
    await user.click(screen.getByTestId('wis2-step-3-toggle'));
    const hint = screen.getByTestId('wis2-topics-hint');
    expect(hint.childNodes).toHaveLength(1);
    expect(hint.textContent).toBe(
      'Built from your centre-id. [Confirm the topic names with CMO]',
    );
    expect(screen.getByTestId('wis2-supplementary')).toBeInTheDocument();
  });
});
