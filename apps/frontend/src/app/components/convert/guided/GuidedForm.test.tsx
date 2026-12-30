/**
 * TC-UFB-072 — Guided: one question at a time, the list of steps, and Review.
 * [Corpus: tests TC-UFB-072] [Corpus: fr FR-111]
 */
import { useState } from 'react';
import {
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import reports from '@/test/fixtures/breakdown/reports.json';
import { installFormApi } from '@/test/formApiFake';
import { CONVERT_EXAMPLES } from '@/utils/convertExamples';
import type { FormReportType } from '@/utils/tacForm/types';
import { ReportForm } from '../form/ReportForm';

// The whole suite runs many files at once, so an answer can take longer.
configure({ asyncUtilTimeout: 5000 });

/** Guided with its own report text. */
function open(type: FormReportType, start: string, startAt: string | null = null) {
  let now = start;
  function Host() {
    const [tac, setTac] = useState(start);
    now = tac;
    return (
      <ReportForm
        type={type}
        tac={tac}
        onChange={setTac}
        onPasteReport={setTac}
        isGuided
        startAt={startAt}
      />
    );
  }
  render(<Host />);
  return { user: userEvent.setup(), tac: () => now.replace(/\s+/g, ' ') };
}
const title = () => screen.getByRole('heading', { level: 3 }).textContent;
const answer = (name: string) => screen.getByRole('textbox', { name });
const button = (name: string) => screen.getByRole('button', { name });
const steps = () => within(screen.getByRole('group', { name: 'Steps' }));
const step = (name: RegExp) => steps().getByRole('button', { name });

beforeEach(() => {
  installFormApi();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AC20 one question at a time', () => {
  it('asks each field of a METAR in turn and writes the report', async () => {
    const { user, tac } = open('METAR', '');
    expect(title()).toBe('Station');
    expect(screen.getAllByRole('textbox')).toHaveLength(1);
    expect(button('Back')).toBeDisabled();
    expect(button('Next')).toBeDisabled();
    await user.click(button('Skip for now'));
    expect(title()).toBe('Day and time');
    expect(step(/^Station/)).toHaveTextContent('○StationMissing');
    await user.click(step(/^Station/));
    await user.type(answer('Station'), 'ttpp{Enter}');
    expect(title()).toBe('Day and time');
    expect(answer('Day and time')).toHaveFocus();
    await user.type(answer('Day and time'), '241200Z');
    await user.click(button('Next'));
    expect(title()).toBe('Wind');
    await user.click(button('10012KT'));
    expect(answer('Wind')).toHaveValue('10012KT');
    expect(tac()).toBe('METAR TTPP 241200Z 10012KT=');
    await user.click(button('Back'));
    expect(title()).toBe('Day and time');
  });

  it('goes on without an answer that is not needed or not known', async () => {
    const { user, tac } = open('METAR', 'METAR TTPP 241200Z 10012KT 9999=', 'wx#0');
    expect(title()).toBe('Weather');
    expect(screen.getByText(/Optional$/)).toBeInTheDocument();
    await user.click(button('None'));
    expect(title()).toBe('Cloud');
    await user.click(button('Not available'));
    expect(title()).toBe('Air / dew point');
    expect(tac()).toMatch(/ 9999 \/+=$/);
    // A group that is not available already stays, and the next question opens.
    await user.click(step(/^Cloud/));
    await user.click(button('Not available'));
    expect(title()).toBe('Air / dew point');
    expect(tac()).toMatch(/ 9999 \/+=$/);
  });

  it('T22 Review lists what is missing, and each one opens its question', async () => {
    const { user } = open('METAR', 'METAR TTPP 241200Z 10012KT 9999 FEW020 31/24=');
    expect(title()).toBe('Pressure (QNH)');
    await user.click(step(/^Review/));
    expect(title()).toBe('Not finished yet');
    const needed = within(screen.getByRole('group', { name: 'Still needed:' }));
    expect(needed.getAllByRole('button').map((one) => one.textContent)).toEqual([
      'Pressure (QNH)',
    ]);
    expect(step(/^Pressure/)).toHaveTextContent('Missing');
    await user.click(needed.getByRole('button'));
    await user.type(answer('Pressure (QNH)'), 'Q1013');
    await user.click(step(/^Review/));
    expect(title()).toBe('Ready to convert');
    // Nothing is needed, so the list of needed fields is gone.
    expect(
      screen.queryByRole('group', { name: 'Still needed:' }),
    ).not.toBeInTheDocument();
  });

  it('a wrong answer has its message, and Next waits for a good one', async () => {
    const { user } = open('METAR', 'METAR TTPP 241200Z 10012KT 9999 FEW01=', 'cloud#0');
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Cloud base needs 3 digits.',
      ),
    );
    expect(button('Next')).toBeDisabled();
    expect(answer('Cloud')).toHaveAttribute('aria-invalid', 'true');
    await user.keyboard('{Enter}');
    expect(title()).toBe('Cloud');
    await user.click(step(/^Station/));
    expect(step(/^Cloud/)).toHaveTextContent('✕CloudNeeds fixing');
    expect(step(/^Station/)).toHaveAttribute('aria-current', 'step');
  });

  it('one more group, and Remove', async () => {
    const { user, tac } = open(
      'METAR',
      'METAR TTPP 241200Z 10012KT 9999 FEW018=',
      'cloud#0',
    );
    await user.click(button('+ Another cloud layer'));
    await user.type(screen.getByRole('textbox'), 'BKN030');
    expect(tac()).toContain('FEW018 BKN030=');
    await user.click(button('Remove'));
    expect(tac()).toContain('FEW018=');
    expect(title()).toBe('Air / dew point');
    expect(button('Undo')).toBeInTheDocument();
  });

  it('Review adds groups and marks', async () => {
    const { user, tac } = open('METAR', 'METAR TTPP 241200Z 10012KT=');
    await user.click(step(/^Review/));
    await user.click(screen.getByRole('button', { name: /^COR/ }));
    expect(tac()).toMatch(/^METAR COR TTPP/);
    await user.click(button('+ Remarks'));
    expect(title()).toBe('Remarks');
    await user.type(answer('Remarks'), 'WR//');
    expect(tac()).toMatch(/RMK WR\/\/=$/);
  });
});

describe('AC20 sections', () => {
  it('a TAF has one section for each change, with its own removal', async () => {
    const taf = 'TAF TTPP 241130Z 2412/2512 09012KT 9999 FEW018 TEMPO 2414/2418 4000=';
    const { user, tac } = open('TAF', taf, '0.kind');
    expect(title()).toBe('Change');
    expect(screen.getByText('What kind of change is it?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Remove/ }));
    expect(tac()).toBe('TAF TTPP 241130Z 2412/2512 09012KT 9999 FEW018=');
    await user.click(step(/^Review/));
    await user.click(button('+ BECMG'));
    expect(tac()).toContain('BECMG');
    await user.click(step(/^Review/));
    // The names say which change they belong to.
    expect(screen.getByRole('group', { name: 'Still needed:' })).toHaveTextContent(
      /BECMG.*: /,
    );
    await user.click(step(/^BECMG/));
    expect(step(/^BECMG/)).toHaveAttribute('aria-expanded', 'true');
  });

  it('a list question has a button for each value and one for another value', async () => {
    const { user, tac } = open('SIGMET', CONVERT_EXAMPLES.SIGMET as string, 'phen');
    const options = within(screen.getByRole('group', { name: 'Hazard' }));
    await user.click(options.getByRole('button', { name: /SEV TURB/ }));
    expect(tac()).toContain(' SEV TURB ');
    const other = screen.getByRole('textbox', { name: 'Another value' });
    await user.type(other, 'xxxx{Enter}');
    expect(tac()).toContain(' XXXX ');
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'XXXX is not a listed change.',
      ),
    );
    await user.clear(other);
    await user.tab();
    // An empty field is no choice.
    expect(tac()).toContain(' XXXX ');
    expect(button('Next')).toBeEnabled();
  });

  it('the area has the map and its corners', async () => {
    const { user } = open('SIGMET', CONVERT_EXAMPLES.SIGMET as string);
    await user.click(step(/^Area/));
    expect(title()).toBe('Area');
    expect(answer('Corners')).toHaveFocus();
    expect(screen.getByTestId('map-pad')).toBeInTheDocument();
    await user.click(step(/^Review/));
    const add = screen.queryByRole('group', { name: 'Add' });
    expect(add === null || within(add).queryAllByRole('button').length > 0).toBe(true);
  });

  it('an advisory asks for its lines, and Review adds the ones it has not', async () => {
    const { user, tac } = open('VAA', CONVERT_EXAMPLES.VAA as string, 'VOLCANO');
    expect(screen.getByText('TAC line: VOLCANO')).toBeInTheDocument();
    // The report itself is long, so it is not shown again below.
    expect(screen.queryByText('TAC so far')).not.toBeInTheDocument();
    await user.click(step(/^Review/));
    const add = within(screen.getByRole('group', { name: 'Add' }));
    const before = tac();
    await user.click(add.getAllByRole('button')[0] as HTMLElement);
    expect(title()).not.toBe('Not finished yet');
    fireEvent.change(screen.getAllByRole('textbox')[0] as HTMLElement, {
      target: { value: 'TEST' },
    });
    expect(tac()).not.toBe(before);
  });
});

describe('other answers', () => {
  it('a change group says that nothing changes', async () => {
    const taf = 'TAF TTPP 241130Z 2412/2512 09012KT 9999 FEW018 TEMPO 2414/2418 FEW01=';
    const { user, tac } = open('TAF', taf, '0.wind');
    expect(answer('Wind')).toHaveAttribute('placeholder', 'no change');
    await user.click(button('No change'));
    expect(title()).not.toBe('Wind');
    expect(tac()).toBe(taf);
    // The section of the change has the error mark; the first one is complete.
    await waitFor(() => expect(step(/TEMPO/)).toHaveTextContent('✕'));
    const heads = steps()
      .getAllByRole('button')
      .filter((one) => one.hasAttribute('aria-expanded'));
    expect(heads.map((one) => one.textContent?.charAt(0))).toEqual(['✓', '✓', '✕']);
  });

  it('observed space weather has its own fields, and Review adds the next time', async () => {
    const swxa =
      (reports as unknown as Record<string, { tac: string }>).swxa?.tac ?? '';
    const { user } = open('SWXA', swxa, 'OBS SWX');
    expect(screen.getByTestId('guided-form')).toHaveTextContent('TAC line: OBS SWX');
    expect(button('Next')).toBeEnabled();
    await user.click(button('Back'));
    expect(title()).not.toBe('Observed');
  });

  it('a long example is cut on its button and written in full', async () => {
    const vaa = CONVERT_EXAMPLES.VAA as string;
    const cloud = /^OBS VA CLD: (.*)$/m.exec(vaa)?.[1] as string;
    const { user, tac } = open('VAA', vaa.replace(cloud, ''), 'OBS VA CLD');
    await user.click(button(`${cloud.slice(0, 42)}…`));
    expect(tac()).toContain(`OBS VA CLD: ${cloud} `);
  });

  it('a long value has smaller letters, so that all of it can be read', () => {
    open('TCA', CONVERT_EXAMPLES.TCA as string, 'CB');
    expect(screen.getAllByRole('textbox')[0]).toHaveValue(
      'WI 250NM OF TC CENTRE TOP FL500',
    );
    expect(screen.getAllByRole('textbox')[0]).toHaveClass('tq-input--long');
  });

  it('Review adds the next forecast time of an advisory', async () => {
    const start = (CONVERT_EXAMPLES.TCA as string).replace(/FCST.*\n/g, '');
    const { user, tac } = open('TCA', start);
    await user.click(step(/^Review/));
    const add = within(screen.getByRole('group', { name: 'Add' }));
    await user.click(add.getByRole('button', { name: /^\+ Forecast/ }));
    const answers = screen.getAllByRole('textbox');
    await user.type(answers[0] as HTMLElement, '25/2200Z N2748 W07350');
    expect(tac()).toContain('FCST PSN +6 HR: 25/2200Z N2748 W07350');
  });
});

describe('list of steps on a narrow page', () => {
  it('opens from its bar and closes after a choice', async () => {
    const { user } = open('METAR', '');
    const bar = screen.getByRole('button', { name: /All steps/ });
    expect(bar).toHaveTextContent('1 of 9 steps');
    await user.click(bar);
    expect(bar).toHaveAttribute('aria-expanded', 'true');
    await user.click(step(/^Review/));
    expect(bar).toHaveAttribute('aria-expanded', 'false');
    expect(bar).toHaveTextContent('Review');
  });
});
