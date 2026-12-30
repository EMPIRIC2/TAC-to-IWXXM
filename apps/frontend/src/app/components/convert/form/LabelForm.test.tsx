/**
 * TC-UFB-058 — the forms of the advisories and the volcano notice.
 * [Corpus: tests TC-UFB-058] [Corpus: fr FR-109] [Corpus: fr FR-110]
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { recordedReport } from '@/test/breakdownSamples';
import { installFormApi } from '@/test/formApiFake';
import { jsonResponse } from '@/test/workApiFake';
import { labelsOf } from '@/utils/tacForm/labels';
import { parseTac } from '@/utils/tacForm/parse';
import type { LabelReportType } from '@/utils/tacForm/types';
import { ReportForm } from './ReportForm';

const VAA = recordedReport('vaa').tac;
const TCA = recordedReport('tca').tac;
const SWXA = recordedReport('swxa').tac;
const VONA = recordedReport('vona').tac;

function setup(type: LabelReportType, start: string) {
  let now = start;
  function Host() {
    const [tac, setTac] = useState(start);
    now = tac;
    return (
      <ReportForm type={type} tac={tac} onChange={setTac} onPasteReport={vi.fn()} />
    );
  }
  render(<Host />);
  return { user: userEvent.setup(), tac: () => now };
}
const field = (name: string) => screen.getByRole('textbox', { name });
const list = (name: string) => screen.getByRole('combobox', { name });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const words = (input: HTMLElement) =>
  document.getElementById(input.getAttribute('aria-describedby') as string);

/** The service explains whole lines: a label, then its words. */
function explain(line: string, explanation: string) {
  installFormApi({
    decode: async (init) => {
      const { tac } = JSON.parse(String(init?.body)) as { tac: string };
      const start = tac.indexOf(line);
      const segment = { code: line, explanation, start, end: start + line.length };
      return jsonResponse({ segments: [segment], residuals: [], partial: false });
    },
  });
}

beforeEach(() => {
  installFormApi();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AC13 fields of the advisories', () => {
  it.each([
    ['VAA', VAA],
    ['TCA', TCA],
    ['VONA', VONA],
  ] as const)('shows every label of a %s with its text', (type, tac) => {
    setup(type, tac);
    const { fields } = parseTac(type, tac);
    for (const label of labelsOf(type)) {
      const found = fields.find((one) => one.id === label);
      const input = screen.queryByLabelText(label, { exact: true, selector: 'input' });
      if (found) {
        expect(input).toHaveValue(found.text.replace(/\s+/g, ' '));
      } else {
        expect(input).toBeNull();
      }
    }
    expect(screen.queryByTestId('form-no-field')).toBeNull();
  });

  it('changes only one line', async () => {
    const { user, tac } = setup('VAA', VAA);
    await user.clear(field('AREA'));
    await user.type(field('AREA'), 'japan');
    expect(tac()).toBe(VAA.replace('RUSSIA', 'JAPAN'));
  });

  it('does not repeat the lines above the form', () => {
    setup('VONA', VONA);
    expect(screen.queryByRole('group', { name: /^Report being built/ })).toBeNull();
  });

  it('adds a label that few reports have', async () => {
    const { user, tac } = setup('VAA', VAA);
    await user.click(button('+ STATUS'));
    expect(field('STATUS')).toHaveFocus();
    await user.type(field('STATUS'), 'TEST');
    expect(tac()).toContain('VA ADVISORY\nSTATUS: TEST\nDTG');
  });

  it('keeps a typed colour code', async () => {
    const { user, tac } = setup('VONA', VONA);
    await user.clear(list('CURRENT COLOUR CODE'));
    await user.type(list('CURRENT COLOUR CODE'), 'purple{Enter}');
    expect(tac()).toBe(VONA.replace('YELLOW', 'PURPLE'));
  });
});

describe('AC13 forecast steps', () => {
  it('adds the next step and takes the last one out', async () => {
    const { user, tac } = setup('TCA', TCA);
    expect(screen.queryByLabelText('FCST PSN +12 HR')).toBeNull();
    await user.click(button('+ Forecast +12 HR'));
    expect(field('FCST PSN +12 HR')).toHaveFocus();
    expect(field('FCST MAX WIND +12 HR')).toBeInTheDocument();
    await user.click(button('Remove +12 HR'));
    expect(tac()).toBe(TCA);
    await user.click(button('Remove +6 HR'));
    expect(tac()).not.toContain('FCST');
    expect(screen.queryByRole('button', { name: /^Remove \+/ })).toBeNull();
    await user.click(button('Undo'));
    expect(tac()).toBe(TCA);
  });

  it('offers no step after the last one', () => {
    setup('SWXA', SWXA);
    expect(screen.queryByRole('button', { name: /^\+ Forecast/ })).toBeNull();
    expect(button('Remove +24 HR')).toBeInTheDocument();
  });
});

describe('AC15 words of a line', () => {
  const checked = { timeout: 3000 };

  it('leaves the label out and counts the corners', async () => {
    const line = 'FL250/300 N5400 E15930 - N5400 E16100 - N5300 E15945 MOV SE 20KT';
    explain(
      line,
      'Observed volcanic ash cloud: flight level 250 to 300 54 degrees 00 minutes north 159 degrees 30 minutes east - 54 degrees 00 minutes north 161 degrees 00 minutes east - 53 degrees 00 minutes north 159 degrees 45 minutes east',
    );
    setup('VAA', VAA);
    await waitFor(
      () =>
        expect(words(field('OBS VA CLD'))).toHaveTextContent(
          /^flight level 250 to 300 3 corners$/,
        ),
      checked,
    );
  });

  it('does not repeat a value that is its own words', async () => {
    explain('TOKYO', 'Volcanic ash advisory centre: TOKYO');
    setup('VAA', VAA);
    await waitFor(
      () => expect(words(field('VAAC'))?.childElementCount).toBe(1),
      checked,
    );
    expect(words(field('VAAC'))).toHaveTextContent(/^$/);
  });
});

describe('AC13 observed space weather', () => {
  const LINE = '08/0100Z SEV MNH MSH W18000 - E18000 DAYSIDE';
  const swap = (line: string) => SWXA.replace(LINE, line);

  it('writes the areas in report order', async () => {
    const { user, tac } = setup('SWXA', SWXA);
    expect(button('MNH')).toHaveAttribute('aria-pressed', 'true');
    await user.click(button('HNH'));
    expect(tac()).toBe(swap('08/0100Z SEV HNH MNH MSH W18000 - E18000 DAYSIDE'));
    await user.click(button('MNH'));
    expect(tac()).toBe(swap('08/0100Z SEV HNH MSH W18000 - E18000 DAYSIDE'));
  });

  it('writes the time, the strength and the rest', async () => {
    const { user, tac } = setup('SWXA', SWXA);
    await user.clear(field('Time'));
    await user.type(field('Time'), '08/0200Z');
    await user.click(list('Strength'));
    await user.click(screen.getByRole('option', { name: /^MOD/ }));
    const more = screen.getByRole('textbox', { name: /^Longitudes, level/ });
    await user.clear(more);
    await user.type(more, 'abv fl340');
    expect(more).toHaveValue('ABV FL340');
    expect(tac()).toContain('OBS SWX: 08/0200Z MOD MNH MSH');
    expect(tac()).toContain('ABV FL340');
  });

  it('starts from an empty report', async () => {
    const { user, tac } = setup('SWXA', '');
    await user.type(field('Time'), '08/0100Z');
    expect(tac()).toBe('SWX ADVISORY\nOBS SWX: 08/0100Z=');
  });

  it('shows a line with two strengths as one field', () => {
    const line = '08/0100Z SEV MNH DAYSIDE MOD HNH';
    setup('SWXA', swap(line));
    expect(field('OBS SWX')).toHaveValue(line);
    expect(screen.queryByRole('group', { name: 'Areas affected' })).toBeNull();
  });
});

describe('AC18 map of an advisory', () => {
  it('can be hidden', async () => {
    const { user } = setup('VAA', VAA);
    expect(screen.getByTestId('map-pad')).toBeInTheDocument();
    await user.click(button('Hide map'));
    expect(screen.queryByTestId('map-pad')).toBeNull();
    await user.click(button('Show map'));
    expect(screen.getByTestId('map-pad')).toBeInTheDocument();
  });

  it('draws the layer of the field in use, else the picked one', async () => {
    const { user } = setup('VAA', VAA);
    expect(button('Observed')).toHaveAttribute('aria-pressed', 'true');
    await user.click(field('FCST VA CLD +6 HR'));
    expect(button('+6 h')).toHaveAttribute('aria-pressed', 'true');
    await user.click(button('+12 h'));
    await user.click(field('RMK'));
    expect(button('+12 h')).toHaveAttribute('aria-pressed', 'true');
  });

  it('writes a position and the size of the cloud', () => {
    const { tac } = setup('TCA', TCA);
    fireEvent.keyDown(button(/^Observed, N2706/), { key: 'ArrowRight' });
    expect(tac()).toBe(TCA.replace('W07306', 'W07300'));
    fireEvent.keyDown(button(/^Cloud radius, 250/), { key: 'ArrowDown' });
    expect(tac()).toContain('WI 240NM OF TC CENTRE');
  });
});
