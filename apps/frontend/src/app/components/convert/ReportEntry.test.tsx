/**
 * TC-UFB-040 / TC-UFB-048 — report type, Text and Form, and examples.
 * [Corpus: tests TC-UFB-040 TC-UFB-048] [Corpus: fr FR-109]
 */
import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { installFormApi } from '@/test/formApiFake';
import type { TacProduct } from '@/utils/tacProduct';
import { ReportEntry, type EntryMode } from './ReportEntry';

const METAR = 'METAR TTPP 241200Z 10012KT=';
const TAF = 'TAF TTPP 241130Z 2412/2512 09012KT 9999=';

/** The panel with its own state. */
function setup(
  start = '',
  startType: TacProduct = 'METAR',
  startMode: EntryMode = 'text',
) {
  let now = start;
  function Host() {
    const [report, setReport] = useState({ tac: start, type: startType });
    const [mode, setMode] = useState<EntryMode>(startMode);
    now = report.tac;
    return (
      <ReportEntry
        {...report}
        mode={mode}
        examples={{ METAR, TAF }}
        onChange={(tac, type) => setReport({ tac, type })}
        onMode={setMode}
      />
    );
  }
  render(<Host />);
  return { user: userEvent.setup(), tac: () => now };
}
const typeSelect = () => screen.getByRole('combobox', { name: 'Report type' });
const editor = () => screen.getByRole('textbox', { name: 'TAC report text' });

beforeEach(() => {
  installFormApi();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AC9 AC10 report type', () => {
  it('follows a pasted report', async () => {
    const { user } = setup();
    await user.click(editor());
    await user.paste(TAF);
    expect(typeSelect()).toHaveValue('TAF');
  });

  it('keeps the chosen type for an empty text', async () => {
    const { user } = setup('', 'SPECI');
    expect(typeSelect()).toHaveValue('SPECI');
    await user.selectOptions(typeSelect(), 'TAF');
    expect(typeSelect()).toHaveValue('TAF');
  });

  it('takes the WMO heading line out', () => {
    const { tac } = setup();
    fireEvent.change(editor(), { target: { value: `FTCA31 TTPP 241100\n${TAF}` } });
    expect(tac()).toBe(TAF);
    expect(typeSelect()).toHaveValue('TAF');
  });

  it('keeps the type for a text that names none', () => {
    setup('', 'TAF');
    fireEvent.change(editor(), { target: { value: 'TTPP 241130Z' } });
    expect(typeSelect()).toHaveValue('TAF');
  });

  it('AC44 has the nine types and takes no other', () => {
    setup();
    const names = Array.from(
      typeSelect().querySelectorAll('option'),
      (one) => one.value,
    );
    expect(names).toEqual([
      'METAR',
      'SPECI',
      'TAF',
      'SIGMET',
      'AIRMET',
      'VAA',
      'TCA',
      'SWXA',
      'VONA',
    ]);
    expect(typeSelect().tagName).toBe('SELECT');
  });

  it('writes a METAR as a SPECI', async () => {
    const { user, tac } = setup(METAR);
    await user.selectOptions(typeSelect(), 'SPECI');
    expect(tac()).toBe(METAR.replace('METAR', 'SPECI'));
  });

  it('empties the report for another type, with Undo', async () => {
    const { user, tac } = setup(METAR);
    await user.selectOptions(typeSelect(), 'TAF');
    expect(tac()).toBe('');
    expect(screen.getByRole('status')).toHaveTextContent('METAR report removed');
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(tac()).toBe(METAR);
    expect(typeSelect()).toHaveValue('METAR');
    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('AC11 Text and Form', () => {
  it('shows and changes the same report', async () => {
    const { user, tac } = setup(METAR);
    await user.click(screen.getByRole('button', { name: 'Form' }));
    expect(screen.getByRole('button', { name: 'Form' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(tac()).toBe(METAR);
    await user.type(screen.getByRole('textbox', { name: 'Station' }), '{Backspace}B');
    await user.click(screen.getByRole('button', { name: 'Text' }));
    expect(editor()).toHaveValue(METAR.replace('TTPP', 'TTPB'));
  });

  it('takes a whole report that is pasted in a field', async () => {
    const { user, tac } = setup(METAR, 'METAR', 'form');
    await user.click(screen.getByRole('textbox', { name: 'Station' }));
    await user.paste(TAF);
    expect(tac()).toBe(TAF);
    expect(screen.getByRole('textbox', { name: 'Valid' })).toHaveValue('2412/2512');
  });
});

describe('Examples', () => {
  it('fills the report', async () => {
    const { user, tac } = setup();
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Load an example report' }),
      'TAF',
    );
    expect(tac()).toBe(TAF);
    expect(typeSelect()).toHaveValue('TAF');
  });
});
