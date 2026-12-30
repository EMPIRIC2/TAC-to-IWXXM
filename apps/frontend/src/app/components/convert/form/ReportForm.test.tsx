/**
 * TC-UFB-040 to TC-UFB-045 — the report form for METAR, SPECI and TAF.
 * [Corpus: tests TC-UFB-041 TC-UFB-042 TC-UFB-043 TC-UFB-044 TC-UFB-045]
 * [Corpus: fr FR-109]
 */
import { useState } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { installFormApi } from '@/test/formApiFake';
import type { LineReportType } from '@/utils/tacForm/types';
import { ReportForm } from './ReportForm';

const METAR = 'METAR TTPP 241200Z 10012KT 9999 -SHRA FEW018 29/24 Q1013=';
const TAF = 'TAF TTPP 241130Z 2412/2512 09012KT 9999 FEW018 TEMPO 2414/2418 4000 SHRA=';

/** The form with its own report text. */
function setup(type: LineReportType, start: string) {
  const onPasteReport = vi.fn();
  let now = start;
  function Host() {
    const [tac, setTac] = useState(start);
    now = tac;
    return (
      <>
        <ReportForm
          type={type}
          tac={tac}
          onChange={setTac}
          onPasteReport={onPasteReport}
        />
        <button type="button" onClick={() => setTac(start)}>
          Outside
        </button>
      </>
    );
  }
  render(<Host />);
  return { user: userEvent.setup(), onPasteReport, tac: () => now };
}
const field = (name: string | RegExp) => screen.getByRole('textbox', { name });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
/** Button of one group in the report being built. */
const group = (name: string) =>
  within(screen.getByRole('group', { name: /^Report being built/ })).getByRole(
    'button',
    {
      name,
    },
  );
const words = (input: HTMLElement) =>
  document.getElementById(input.getAttribute('aria-describedby') as string);
const checked = { timeout: 3000 };

beforeEach(() => {
  installFormApi();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AC13 fields of a METAR', () => {
  it('shows each group in its field', () => {
    setup('METAR', METAR);
    expect(field('Station')).toHaveValue('TTPP');
    expect(field('Wind')).toHaveValue('10012KT');
    expect(field('Cloud')).toHaveValue('FEW018');
    expect(field('Trend')).toHaveAttribute('placeholder', 'NOSIG');
  });

  it('changes only the wind group', async () => {
    const { user, tac } = setup('METAR', METAR);
    await user.clear(field('Wind'));
    await user.type(field('Wind'), '18015');
    await user.tab();
    expect(tac()).toBe(METAR.replace('10012KT', '18015KT'));
    expect(field('Wind')).toHaveValue('18015KT');
  });

  it('moves to the next field on Enter, and stays at the last one', async () => {
    const { user } = setup('METAR', METAR);
    await user.click(field('Station'));
    await user.keyboard('{Enter}');
    expect(field('Day and time')).toHaveFocus();
    await user.click(field('Trend'));
    await user.keyboard('{Enter}');
    expect(field('Trend')).toHaveFocus();
  });

  it('gives a whole pasted report to the page, and keeps a pasted group', async () => {
    const { user, onPasteReport, tac } = setup('METAR', METAR);
    await user.click(field('Station'));
    await user.paste(TAF);
    expect(onPasteReport).toHaveBeenCalledExactlyOnceWith(TAF);
    expect(tac()).toBe(METAR);
    await user.clear(field('Station'));
    await user.paste('TBPB');
    expect(tac()).toBe(METAR.replace('TTPP', 'TBPB'));
  });

  it('starts again when the text comes from outside', async () => {
    const { user } = setup('METAR', METAR);
    await user.clear(field('Wind'));
    await user.click(button('Outside'));
    expect(field('Wind')).toHaveValue('10012KT');
  });
});

describe('AC14 AC15 marks and words', () => {
  it('shows the words of the service, and none before the answer', async () => {
    setup('METAR', METAR);
    expect(words(field('Wind'))).toHaveTextContent('');
    await waitFor(
      () => expect(words(field('Wind'))).toHaveTextContent('Wind from 100° at 12 kt'),
      checked,
    );
    expect(words(field('Station'))).toHaveTextContent(/^Location indicator$/);
    expect(words(field('Station'))).toHaveAttribute('data-level', 'ok');
  });

  it('shows the name of a station that the service knows', async () => {
    setup('METAR', METAR.replace('TTPP', 'EGLL'));
    await waitFor(
      () => expect(words(field('Station'))).toHaveTextContent('London Heathrow'),
      checked,
    );
  });

  it('marks a wrong value only after the answer', async () => {
    const { user } = setup('METAR', METAR);
    await waitFor(
      () => expect(words(field('Cloud'))).toHaveTextContent('Few'),
      checked,
    );
    await user.type(field('Cloud'), '{Backspace}');
    expect(words(field('Cloud'))).toHaveTextContent('');
    expect(field('Cloud')).toHaveAttribute('aria-invalid', 'false');
    await waitFor(
      () =>
        expect(words(field('Cloud'))).toHaveTextContent('✕ Cloud base needs 3 digits.'),
      checked,
    );
    expect(field('Cloud')).toHaveAttribute('aria-invalid', 'true');
    expect(within(screen.getByTestId('form-strip')).getByText('FEW01')).toHaveClass(
      'tf-group--error',
    );
  });

  it('marks an unknown station as a warning', async () => {
    setup('METAR', METAR.replace('TTPP', 'ZZZZ'));
    await waitFor(
      () => expect(words(field('Station'))).toHaveTextContent('! Station not known.'),
      checked,
    );
    expect(field('Station')).toHaveAttribute('aria-invalid', 'false');
  });
});

describe('AC34 no connection', () => {
  it('keeps the form working and says that checks need a connection', async () => {
    installFormApi({ lint: new TypeError('offline') });
    const { user, tac } = setup('METAR', METAR);
    await user.type(field('Cloud'), '{Backspace}');
    expect(
      await screen.findByText('Checks need a connection.', {}, checked),
    ).toBeVisible();
    expect(tac()).toContain('FEW01 ');
    expect(words(field('Cloud'))).toHaveTextContent('');
  });

  it('says when the service refused', async () => {
    installFormApi({ lint: { status: 422, body: {} } });
    setup('METAR', METAR);
    expect(
      await screen.findByText(/^The checks did not run\./, {}, checked),
    ).toBeVisible();
  });
});

describe('AC12 groups with no field', () => {
  it('names them and keeps them in the text', async () => {
    const { user, tac } = setup('METAR', METAR.replace('9999', '9999 ABC123'));
    expect(screen.getByTestId('form-no-field')).toHaveTextContent(
      'No field for: ABC123Kept as typed. Switch to Text to change it.',
    );
    expect(
      screen.getByText('Some of this report has no field. See the note below.'),
    ).toBeVisible();
    await user.clear(field('Wind'));
    expect(tac()).toContain('ABC123');
  });
});

describe('AC16 strip and help line', () => {
  it('goes to the field of a chosen group', async () => {
    const { user } = setup('METAR', METAR);
    expect(
      screen.getByText('All groups read. Enter moves to the next one.'),
    ).toBeVisible();
    await user.click(group('Q1013'));
    expect(field('Pressure (QNH)')).toHaveFocus();
    expect(group('Q1013')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('form-strip')).toHaveTextContent(
      'Pressure (QNH) at sea level',
    );
  });

  it('asks for the first group of an empty report', () => {
    setup('METAR', '');
    expect(
      screen.getByText('Type each group, or paste a report into any field.'),
    ).toBeVisible();
  });

  it('fills an example', async () => {
    const { user, tac } = setup('METAR', METAR);
    await user.click(field('Wind'));
    await user.click(button('10018G30KT'));
    expect(tac()).toContain('10018G30KT');
    expect(field('Wind')).toHaveFocus();
  });

  it('writes the wind as not available, and Undo is the same button', async () => {
    const { user, tac } = setup('METAR', METAR);
    await user.click(field('Wind'));
    await user.click(button('Not available'));
    expect(tac()).toBe(METAR.replace('10012KT', '/////KT'));
    expect(button('Not available')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('button', { name: '00000KT' })).toBeNull();
    await user.click(button('Not available'));
    expect(tac()).toBe(METAR);
  });

  it('changes the unit and shows the value before', async () => {
    const { user, tac } = setup('METAR', METAR);
    await user.click(field('Wind'));
    await user.click(button('m/s'));
    expect(tac()).toContain('10006MPS');
    expect(words(field('Wind'))).toHaveTextContent('(was 10012KT)');
    expect(button('10009G15MPS')).toBeVisible();
    expect(field('Wind')).toHaveFocus();
    await user.click(button('m/s'));
    await user.click(button('kt'));
    expect(tac()).toBe(METAR);
  });

  it('shows the sample in the unit in use', async () => {
    const { user } = setup('METAR', '');
    await user.click(field('Pressure (QNH)'));
    await user.click(button('inHg'));
    expect(field('Pressure (QNH)')).toHaveAttribute('placeholder', 'A2992');
  });

  it('removes a field with Undo in focus', async () => {
    const { user, tac } = setup('METAR', METAR);
    await user.click(button('Remove weather'));
    expect(tac()).toBe(METAR.replace(' -SHRA', ''));
    expect(screen.getByRole('status')).toHaveTextContent('Weather removed');
    expect(button('Undo')).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(tac()).toBe(METAR);
    expect(field('Weather')).toHaveFocus();
  });

  it('adds another cloud layer and an optional field', async () => {
    const { user, tac } = setup('METAR', METAR);
    await user.click(field('Cloud'));
    await user.click(button('+ Another cloud layer'));
    expect(field('Cloud 2')).toHaveFocus();
    await user.keyboard('bkn030');
    expect(tac()).toBe(METAR.replace('FEW018', 'FEW018 BKN030'));
    await user.click(button('+ Remarks'));
    expect(field('Remarks')).toHaveFocus();
    await user.keyboard('hzy t=1');
    expect(tac()).toMatch(/ RMK HZY T 1=$/);
  });

  it('marks the report as corrected, automatic and missing', async () => {
    const { user, tac } = setup('METAR', METAR);
    await user.click(button('COR'));
    expect(tac()).toMatch(/^METAR COR TTPP/);
    expect(button('COR')).toHaveAttribute('aria-pressed', 'true');
    await user.click(button('NIL'));
    expect(tac()).toBe('METAR COR TTPP 241200Z NIL=');
    expect(screen.queryByRole('textbox', { name: 'Wind' })).toBeNull();
    await user.click(button('Undo'));
    expect(tac()).toBe(METAR.replace('METAR', 'METAR COR'));
  });
});

describe('AC17 form of a TAF', () => {
  const parts = () => screen.getAllByTestId('taf-part');

  it('shows heading, timeline, base forecast and changes', async () => {
    setup('TAF', TAF);
    expect(field('Issued')).toHaveValue('241130Z');
    expect(field('Valid')).toHaveValue('2412/2512');
    expect(screen.getByRole('img')).toHaveAccessibleName(
      'Forecast timeline: TEMPO 2414/2418',
    );
    expect(parts().map((part) => part.textContent)).toEqual([
      'Base forecast09012KT 9999 FEW018Whole TAF',
      'TEMPO4000 SHRA2414/2418',
    ]);
    await waitFor(
      () => expect(parts()[1]).toHaveTextContent('Day 24 14:00 to day 24 18:00'),
      checked,
    );
  });

  it('has no timeline without a valid period', () => {
    setup('TAF', 'TAF TTPP 241130Z=');
    expect(screen.queryByTestId('taf-timeline')).toBeNull();
    expect(parts()[0]).toHaveTextContent('Nothing entered');
  });

  it('opens and closes a part', async () => {
    const { user } = setup('TAF', TAF);
    expect(field('Wind')).toHaveValue('09012KT');
    await user.click(parts()[1] as HTMLElement);
    expect(field('Wind')).toHaveAttribute('placeholder', 'no change');
    expect(field('Visibility')).toHaveValue('4000');
    await user.click(parts()[1] as HTMLElement);
    expect(screen.queryByRole('textbox', { name: 'Wind' })).toBeNull();
  });

  it('adds a TEMPO group and removes it', async () => {
    const { user, tac } = setup('TAF', TAF);
    await user.click(button('+ TEMPO'));
    expect(field('Period')).toHaveFocus();
    expect(parts()[2]).toHaveTextContent('No period yet');
    await user.keyboard('2420/2422');
    expect(screen.getAllByTestId('taf-bar')).toHaveLength(2);
    expect(tac()).toBe(TAF.replace('=', ' TEMPO 2420/2422='));
    await user.click(button('Remove TEMPO'));
    expect(tac()).toBe(TAF);
    expect(screen.getAllByTestId('taf-bar')).toHaveLength(1);
    expect(button('Undo')).toHaveFocus();
  });

  it('changes the kind from the list, or to a typed one with a warning', async () => {
    const { user, tac } = setup('TAF', TAF);
    await user.click(parts()[1] as HTMLElement);
    const kind = screen.getByRole('combobox', { name: 'Change' });
    await user.click(kind);
    expect(screen.getAllByRole('option')).toHaveLength(7);
    await user.click(screen.getByRole('option', { name: /^PROB40 TEMPO/ }));
    expect(tac()).toContain('PROB40 TEMPO 2414/2418');
    await user.clear(kind);
    await user.type(kind, 'xxxx{Enter}');
    expect(tac()).toContain(' XXXX 2414/2418');
    await waitFor(
      () => expect(words(kind)).toHaveTextContent('! XXXX is not a listed change.'),
      checked,
    );
  });

  it('shows an FM group as one group with a start time', async () => {
    const { user } = setup('TAF', TAF.replace('=', ' FM242200 07006KT='));
    await user.click(group('FM242200'));
    expect(field('Period')).toHaveFocus();
    expect(button('241800')).toBeVisible();
    expect(field('Period')).toHaveAttribute('placeholder', '241800');
    await waitFor(
      () => expect(words(field('Period'))).toHaveTextContent('From day 24 at 22:00'),
      checked,
    );
  });

  it('goes to the period of the next change on Enter', async () => {
    const { user } = setup('TAF', TAF);
    await user.click(field('Cloud'));
    await user.keyboard('{Enter}');
    expect(field('Period')).toHaveValue('2414/2418');
    expect(field('Period')).toHaveFocus();
    await user.click(field('Cloud'));
    await user.keyboard('{Enter}');
    expect(field('Cloud')).toHaveFocus();
  });

  it('opens the base forecast from the heading', async () => {
    const { user } = setup('TAF', TAF);
    await user.click(parts()[0] as HTMLElement);
    await user.click(field('Valid'));
    await user.keyboard('{Enter}');
    expect(field('Wind')).toHaveFocus();
    expect(field('Wind')).toHaveValue('09012KT');
    await user.click(parts()[1] as HTMLElement);
    await user.click(group('09012KT'));
    expect(field('Wind')).toHaveValue('09012KT');
  });

  it('adds a removed field of a change again', async () => {
    const { user, tac } = setup('TAF', TAF);
    await user.click(parts()[1] as HTMLElement);
    await user.click(button('Remove visibility'));
    expect(tac()).toBe(TAF.replace(' 4000', ''));
    await user.click(button('+ Visibility'));
    expect(field('Visibility')).toHaveFocus();
  });

  it('marks a part with a wrong value', async () => {
    setup('TAF', TAF.replace('FEW018', 'FEW01'));
    await waitFor(() => expect(parts()[0]).toHaveClass('tf-row--error'), checked);
    expect(parts()[0]).toHaveTextContent('✕ Base forecast');
  });
});
