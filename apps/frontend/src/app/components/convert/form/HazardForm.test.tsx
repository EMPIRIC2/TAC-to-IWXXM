/**
 * TC-UFB-056 / TC-UFB-057 — the form of a SIGMET or AIRMET: fields, value
 * lists, corners and map all show and change the same report text.
 * [Corpus: tests TC-UFB-056 TC-UFB-057] [Corpus: fr FR-109] [Corpus: fr FR-110]
 */
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { recordedReport } from '@/test/breakdownSamples';
import { installFormApi } from '@/test/formApiFake';
import { jsonResponse } from '@/test/workApiFake';
import type { FormReportType } from '@/utils/tacForm/types';
import { ReportForm } from './ReportForm';

const SIGMET = recordedReport('sigmet').tac;
const CORNERS = 'N1200 W06000\nN1400 W05800\nN1200 W05600\nN1000 W05800';

function setup(type: FormReportType, start: string) {
  let now = start;
  let put: (tac: string) => void = () => undefined;
  function Host() {
    const [tac, setTac] = useState(start);
    now = tac;
    put = setTac;
    return (
      <ReportForm type={type} tac={tac} onChange={setTac} onPasteReport={vi.fn()} />
    );
  }
  render(<Host />);
  return {
    user: userEvent.setup(),
    tac: () => now,
    put: (tac: string) => act(() => put(tac)),
  };
}
const field = (name: string | RegExp) => screen.getByRole('textbox', { name });
const list = (name: string) => screen.getByRole('combobox', { name });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const words = (input: HTMLElement) =>
  document.getElementById(input.getAttribute('aria-describedby') as string);
const checked = { timeout: 3000 };

/** One answer of the check service for a piece of the text. */
const finding = (part: string, severity: string, message: string) => ({
  lint: async (init?: RequestInit) => {
    const { tac } = JSON.parse(String(init?.body)) as { tac: string };
    const start = tac.indexOf(part);
    const issue = {
      severity,
      message,
      code: 'VALUE_NOT_LISTED',
      hint: null,
      start,
      end: start + part.length,
    };
    return jsonResponse({ ok: severity !== 'error', issues: start < 0 ? [] : [issue] });
  },
});

let fetchMock: ReturnType<typeof installFormApi>;
beforeEach(() => {
  fetchMock = installFormApi();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AC13 fields of a SIGMET', () => {
  it('shows each group in its field', () => {
    setup('SIGMET', SIGMET);
    expect(field('Air traffic unit')).toHaveValue('TTZP');
    expect(field('SIGMET number')).toHaveValue('2');
    expect(field('Watch office')).toHaveValue('TTPP');
    expect(list('Hazard')).toHaveValue('EMBD TS');
    expect(field('Movement')).toHaveValue('W 10KT');
    expect(field('Corners')).toHaveValue(CORNERS);
    expect(screen.queryByTestId('form-no-field')).toBeNull();
  });

  it('names the number after the report type', async () => {
    const { user } = setup('AIRMET', recordedReport('airmet_vis').tac);
    await user.click(field('AIRMET number'));
    expect(screen.getByTestId('form-strip')).toHaveTextContent(
      /AIRMET number restarts/,
    );
    expect(field('Visibility')).toHaveValue('1500M');
    expect(list('Cause')).toHaveValue('BR');
  });

  it('changes only the level', async () => {
    const { user, tac } = setup('SIGMET', SIGMET);
    await user.clear(field('Level'));
    await user.type(field('Level'), 'FL250/370');
    expect(tac()).toBe(SIGMET.replace('TOP FL450', 'FL250/370'));
  });

  it('takes a group out, and offers it again', async () => {
    const { user, tac } = setup('SIGMET', SIGMET);
    await user.click(button('Remove movement'));
    expect(tac()).toBe(SIGMET.replace(' MOV W 10KT', ''));
    await user.click(button('+ Movement'));
    expect(field('Movement')).toHaveFocus();
  });

  it('shows a cancelled report as text without a field', () => {
    setup('SIGMET', recordedReport('sigmet_cnl').tac);
    expect(screen.getByTestId('form-no-field')).toHaveTextContent('CNL SIGMET 3');
  });
});

describe('AC42 hazard list', () => {
  it('writes a listed hazard with its words', async () => {
    const { user, tac } = setup('SIGMET', SIGMET);
    await user.click(list('Hazard'));
    await user.click(screen.getByRole('option', { name: /^SEV TURB/ }));
    expect(tac()).toBe(SIGMET.replace('EMBD TS', 'SEV TURB'));
    expect(words(list('Hazard'))).toHaveTextContent('Severe turbulence');
  });

  it('keeps a typed hazard, and shows the warning of the service', async () => {
    installFormApi(finding('XXX TURB', 'warning', 'XXX TURB is not a listed hazard.'));
    const { user, tac } = setup('SIGMET', SIGMET);
    await user.clear(list('Hazard'));
    await user.type(list('Hazard'), 'xxx turb{Enter}');
    expect(tac()).toBe(SIGMET.replace('EMBD TS', 'XXX TURB'));
    await waitFor(
      () =>
        expect(words(list('Hazard'))).toHaveTextContent(
          '! XXX TURB is not a listed hazard.',
        ),
      checked,
    );
    expect(list('Hazard')).toHaveAttribute('aria-invalid', 'false');
  });

  it('shows an error of the service in place of the words of the list', async () => {
    installFormApi(finding('EMBD TS', 'error', 'Not a hazard of this region.'));
    setup('SIGMET', SIGMET);
    await waitFor(
      () =>
        expect(words(list('Hazard'))).toHaveTextContent(
          '✕ Not a hazard of this region.',
        ),
      checked,
    );
  });

  it('shows the fields of another hazard', async () => {
    const { user, tac } = setup('SIGMET', SIGMET);
    await user.click(list('Hazard'));
    await user.click(screen.getByRole('option', { name: /^VA CLD/ }));
    expect(tac()).toContain('PIARCO FIR VA CLD OBS');
    await user.type(field('Volcano'), 'MT SOUFRIERE');
    expect(tac()).toContain('MT SOUFRIERE');
    expect(field('Volcano position')).toBeInTheDocument();
  });

  it('writes a listed status', async () => {
    const { user, tac } = setup('SIGMET', SIGMET);
    await user.click(list('Status'));
    await user.click(screen.getByRole('option', { name: /^FCST/ }));
    expect(tac()).toBe(SIGMET.replace(' OBS ', ' FCST '));
  });
});

describe('AC15 words of the service', () => {
  /** Words for some pieces of the text. */
  const decode = (table: Record<string, string>) => ({
    decode: async (init?: RequestInit) => {
      const { tac } = JSON.parse(String(init?.body)) as { tac: string };
      const segments = Object.entries(table).map(([code, explanation]) => {
        const start = tac.lastIndexOf(code);
        return { code, explanation, start, end: start + code.length };
      });
      return jsonResponse({ segments, residuals: [], partial: false });
    },
  });

  it('shows the words of the value, not of `MOV` and `AT`', async () => {
    installFormApi(
      decode({
        MOV: 'Moving',
        '10KT': 'Speed 10 kt',
        PIARCO: 'FIR name (PIARCO)',
        'TTPP-': 'Originating watch office (TTPP)',
      }),
    );
    setup('SIGMET', SIGMET);
    await waitFor(
      () => expect(words(field('Movement'))).toHaveTextContent(/^Speed 10 kt$/),
      checked,
    );
    expect(words(field('Region'))).toHaveTextContent('Flight information region');
    expect(words(field('Watch office'))).toHaveTextContent('watch office (TTPP)');
  });

  it.each([
    [{ '250NM': '250 nautical miles', WI: 'Within' }, '250 nautical miles'],
    [{ WI: 'Within' }, 'Within'],
  ])('shows the size of a cyclone cloud', async (table, wanted) => {
    installFormApi(decode(table as Record<string, string>));
    setup(
      'SIGMET',
      'TTZP SIGMET 5 VALID 241200/241600 TTPP- TTZP PIARCO FIR TC GLORIA PSN N1200 W06000 CB OBS AT 1150Z WI 250NM OF TC CENTRE TOP ABV FL450 NC=',
    );
    await waitFor(
      () => expect(words(field('Extent'))).toHaveTextContent(wanted),
      checked,
    );
  });
});

describe('AC18 corners as text', () => {
  it('keeps the text as typed and writes a closed area', async () => {
    const { user, tac } = setup('SIGMET', SIGMET);
    const corners = field('Corners');
    await user.clear(corners);
    expect(tac()).not.toContain('WI ');
    expect(words(corners)).toHaveTextContent('No corners yet');
    await user.type(corners, 'n12 w060{Enter}n14 w058{Enter}');
    expect(corners).toHaveValue('N12 W060\nN14 W058\n');
    expect(words(corners)).toHaveTextContent('✕ 2 corners, needs at least 3');
    expect(corners).toHaveAttribute('aria-invalid', 'true');
    await user.type(corners, 'n12 w056');
    expect(tac()).toContain('WI N12 W060 - N14 W058 - N12 W056 - N12 W060 TOP');
    expect(words(corners)).toHaveTextContent('3 corners');
  });

  it('shows the finding of the service first', async () => {
    installFormApi(finding('N1400', 'error', 'Latitude is out of range.'));
    setup('SIGMET', SIGMET);
    await waitFor(
      () =>
        expect(words(field('Corners'))).toHaveTextContent(
          '✕ Latitude is out of range.',
        ),
      checked,
    );
  });

  it('follows a report that changes outside the form', () => {
    const { put } = setup('SIGMET', SIGMET);
    put(SIGMET.replace('N1400 W05800', 'N1500 W05800'));
    expect(field('Corners')).toHaveValue(CORNERS.replace('N1400', 'N1500'));
    expect(button(/^Corner 2, N1500 W05800/)).toBeInTheDocument();
  });
});

describe('AC18 AC19 map and text', () => {
  it('writes the corner that an arrow key moves, and nothing else', async () => {
    const { user, tac } = setup('SIGMET', SIGMET);
    act(() => button(/^Corner 2, N1400/).focus());
    await user.keyboard('{ArrowUp}');
    expect(tac()).toBe(SIGMET.replace('N1400 W05800', 'N1410 W05800'));
    expect(field('Corners')).toHaveValue(CORNERS.replace('N1400', 'N1410'));
    await user.keyboard('{ArrowUp}');
    await user.click(button('Undo drawing'));
    expect(tac()).toBe(SIGMET.replace('N1400 W05800', 'N1410 W05800'));
    await user.click(button('Undo drawing'));
    expect(tac()).toBe(SIGMET);
    expect(button('Undo drawing')).toBeDisabled();
  });

  it('asks the service only for the checks', async () => {
    setup('SIGMET', SIGMET);
    fireEvent.keyDown(button('Add band to the map'), { key: 'Enter' });
    await waitFor(() => expect(fetchMock).toHaveBeenCalled(), checked);
    for (const [url] of fetchMock.mock.calls) {
      expect(String(url)).toMatch(/\/(lint-tac|decode-tac)$/);
    }
  });

  it('writes the movement', () => {
    const { tac } = setup('SIGMET', SIGMET);
    fireEvent.keyDown(button(/^Movement, W 10/), { key: 'ArrowUp' });
    expect(tac()).toBe(SIGMET.replace('W 10KT', 'W 15KT'));
  });

  it('has no map for a report without a position', () => {
    setup('SWXA', recordedReport('swxa').tac);
    expect(
      within(screen.getByTestId('report-form')).queryByTestId('map-pad'),
    ).toBeNull();
  });
});
