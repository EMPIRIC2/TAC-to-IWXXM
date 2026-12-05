/**
 * T2.6 — Decode panel Code | Explanation + residual display (UJ-015).
 */

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DecodePanel } from './DecodePanel';

describe('DecodePanel', () => {
  it('is collapsible and shows Code | Explanation rows', async () => {
    const user = userEvent.setup();
    render(
      <DecodePanel
        product="METAR"
        segments={[
          {
            start: 0,
            end: 5,
            code: 'METAR',
            explanation: 'Report type',
          },
          {
            start: 6,
            end: 10,
            code: 'KJFK',
            explanation: 'ICAO station',
          },
        ]}
        residuals={[]}
      />,
    );

    expect(screen.queryByTestId('decode-segments')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Decode/i }));
    expect(screen.getByText('Code')).toBeInTheDocument();
    expect(screen.getByText('Explanation')).toBeInTheDocument();
    expect(screen.getByText('METAR')).toBeInTheDocument();
    expect(screen.getByText('Report type')).toBeInTheDocument();
    expect(screen.getByText('KJFK')).toBeInTheDocument();
  });

  it('renders explicit residuals when undecoded spans exist', async () => {
    const user = userEvent.setup();
    render(
      <DecodePanel
        product="VAA"
        defaultOpen
        segments={[
          {
            start: 0,
            end: 2,
            code: 'VA',
            explanation: 'Volcanic ash advisory marker',
          },
        ]}
        residuals={[
          {
            start: 20,
            end: 40,
            text: 'KARYMSKY 1000-13',
          },
        ]}
      />,
    );

    expect(screen.getByTestId('decode-residuals')).toBeInTheDocument();
    expect(screen.getByText('KARYMSKY 1000-13')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /KARYMSKY 1000-13/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await user.click(screen.getByRole('button', { name: /Decode/i }));
    expect(screen.queryByTestId('decode-residuals')).not.toBeInTheDocument();
  });

  it('marks the residual that matches the selected span', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <DecodePanel
        product="VAA"
        defaultOpen
        selectedStart={20}
        selectedEnd={40}
        onSelect={onSelect}
        segments={[]}
        residuals={[
          {
            start: 20,
            end: 40,
            text: 'KARYMSKY 1000-13',
          },
        ]}
      />,
    );

    const selected = screen.getByRole('button', { name: /KARYMSKY 1000-13/ });
    expect(selected).toHaveAttribute('aria-pressed', 'true');
    expect(selected.className).toContain('bg-sky-100');
    await user.click(selected);
    expect(onSelect).toHaveBeenCalledWith({
      start: 20,
      end: 40,
      code: 'KARYMSKY 1000-13',
    });
  });

  // T3.1 / TC-F9-002 §4 — Plain language block (S013 / EV-009)
  it('renders Plain language block at the top when summary is provided', async () => {
    const user = userEvent.setup();
    const summary =
      'Report type (routine meteorological aerodrome report); station KJFK; from 180° at 4 kt.';
    render(
      <DecodePanel
        product="METAR"
        summary={summary}
        segments={[
          {
            start: 0,
            end: 5,
            code: 'METAR',
            explanation: 'Report type',
          },
        ]}
        residuals={[]}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Decode/i }));
    const block = screen.getByTestId('decode-plain-language');
    expect(block).toBeInTheDocument();
    expect(block).toHaveTextContent(/Plain language/i);
    expect(block).toHaveTextContent(summary);
    // Block appears before the Code | Explanation header.
    const codeHeader = screen.getByText('Code');
    expect(
      block.compareDocumentPosition(codeHeader) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('acknowledges VCSH in plain language and Code | Explanation rows', () => {
    render(
      <DecodePanel
        product="METAR"
        defaultOpen
        summary="Showers in the vicinity; Station TKPK."
        segments={[
          {
            start: 30,
            end: 34,
            code: 'VCSH',
            explanation: 'Showers in the vicinity',
          },
          {
            start: 80,
            end: 96,
            code: 'VCSH-NE/E/SE/WNW',
            explanation:
              'Showers in the vicinity, Northeast, East, Southeast, West-northwest',
          },
        ]}
        residuals={[]}
      />,
    );
    expect(screen.getByTestId('decode-plain-language')).toHaveTextContent(
      /Showers in the vicinity/i,
    );
    expect(screen.getByText('VCSH')).toBeInTheDocument();
    expect(screen.getByText('Showers in the vicinity')).toBeInTheDocument();
    expect(screen.getByText('VCSH-NE/E/SE/WNW')).toBeInTheDocument();
    expect(
      screen.getByText(
        /Showers in the vicinity, Northeast, East, Southeast, West-northwest/i,
      ),
    ).toBeInTheDocument();
  });

  it('updates Plain language text when summary prop changes', () => {
    const { rerender } = render(
      <DecodePanel
        product="METAR"
        defaultOpen
        summary="First summary about KJFK."
        segments={[]}
        residuals={[]}
      />,
    );
    expect(screen.getByTestId('decode-plain-language')).toHaveTextContent(
      'First summary about KJFK.',
    );
    rerender(
      <DecodePanel
        product="METAR"
        defaultOpen
        summary="Updated summary about KORD."
        segments={[]}
        residuals={[]}
      />,
    );
    expect(screen.getByTestId('decode-plain-language')).toHaveTextContent(
      'Updated summary about KORD.',
    );
  });

  it('shows AHL bulletin framing and per-report Code | Explanation rows (TC-EV061-1012-003)', () => {
    render(
      <DecodePanel
        product="METAR"
        defaultOpen
        summary="Bulletin SAUS31 KZNY 121200 (2 reports). Station KJFK. Station KLGA."
        segments={[
          {
            start: 0,
            end: 18,
            code: 'SAUS31 KZNY 121200',
            explanation:
              'WMO abbreviated heading — SAUS31 from KZNY at day-time 121200',
          },
          {
            start: 19,
            end: 24,
            code: 'METAR',
            explanation: 'Report type (routine meteorological aerodrome report)',
          },
          {
            start: 25,
            end: 29,
            code: 'KJFK',
            explanation: 'ICAO station location indicator (KJFK)',
          },
          {
            start: 71,
            end: 76,
            code: 'METAR',
            explanation: 'Report type (routine meteorological aerodrome report)',
          },
          {
            start: 77,
            end: 81,
            code: 'KLGA',
            explanation: 'ICAO station location indicator (KLGA)',
          },
        ]}
        residuals={[]}
      />,
    );
    expect(screen.getByTestId('decode-plain-language')).toHaveTextContent(
      /Bulletin SAUS31 KZNY 121200/,
    );
    expect(screen.getByTestId('decode-plain-language')).toHaveTextContent(/KJFK/);
    expect(screen.getByTestId('decode-plain-language')).toHaveTextContent(/KLGA/);
    expect(screen.getByText('SAUS31 KZNY 121200')).toBeInTheDocument();
    expect(screen.getByText(/abbreviated heading/i)).toBeInTheDocument();
    expect(screen.getByText('KJFK')).toBeInTheDocument();
    expect(screen.getByText('KLGA')).toBeInTheDocument();
  });

  it('hides Plain language block when summary is empty', () => {
    render(
      <DecodePanel
        product="METAR"
        defaultOpen
        summary=""
        segments={[]}
        residuals={[]}
      />,
    );
    expect(screen.queryByTestId('decode-plain-language')).not.toBeInTheDocument();
  });

  it('reports toggles and renders loading, errors, and an empty result independently', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const { rerender } = render(
      <DecodePanel
        segments={[]}
        residuals={[]}
        defaultOpen
        loading
        onOpenChange={onOpenChange}
      />,
    );

    expect(screen.getByRole('status')).toHaveTextContent('Decoding…');
    expect(screen.queryByText('No decode segments yet.')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Decode' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);

    rerender(
      <DecodePanel
        segments={[]}
        residuals={[]}
        defaultOpen
        error="Decode service unavailable"
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Decode' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Decode service unavailable');

    rerender(<DecodePanel segments={[]} residuals={[]} defaultOpen />);
    expect(screen.getByText('No decode segments yet.')).toBeInTheDocument();
  });

  it('pins the reading open and selects a row', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <DecodePanel
        pinned
        decodingProfile="ICAO Annex 3"
        product="METAR"
        segments={[{ start: 0, end: 5, code: 'METAR', explanation: 'Report type' }]}
        residuals={[{ start: 6, end: 8, text: 'XX' }]}
        selectedStart={0}
        selectedEnd={5}
        onSelect={onSelect}
      />,
    );
    expect(screen.queryByRole('button', { name: /^Decode/ })).not.toBeInTheDocument();
    expect(screen.getByTestId('decode-profile-label')).toHaveTextContent(
      'Decoding profile: ICAO Annex 3',
    );
    expect(screen.getByRole('button', { name: /METAR/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(screen.getByRole('button', { name: /METAR/ }));
    expect(onSelect).toHaveBeenCalledWith({ start: 0, end: 5, code: 'METAR' });
    await user.click(screen.getByRole('button', { name: /XX/ }));
    expect(onSelect).toHaveBeenCalledWith({ start: 6, end: 8, code: 'XX' });
  });

  // UX-2026-11-10-live-decode-drawer-fill — fill Results drawer body height
  it('pinned Live decode fills parent height without squat max-height', () => {
    render(
      <DecodePanel
        pinned
        product="SPECI"
        segments={[{ start: 0, end: 5, code: 'SPECI', explanation: 'Report type' }]}
        residuals={[]}
      />,
    );
    const panel = screen.getByTestId('decode-panel');
    const classes = panel.className.split(/\s+/);
    expect(classes).not.toContain('max-h-80');
    expect(classes).toContain('h-full');
    expect(classes).toContain('min-h-0');
  });

  it('compact density keeps Code | Explanation and omits plain language', () => {
    render(
      <DecodePanel
        pinned
        density="compact"
        summary="Plain reading"
        segments={[{ start: 0, end: 5, code: 'METAR', explanation: 'Report type' }]}
        residuals={[]}
      />,
    );
    expect(screen.getByText('METAR')).toBeInTheDocument();
    expect(screen.getByText('Report type')).toBeInTheDocument();
    expect(screen.getByText('Explanation')).toBeInTheDocument();
    expect(screen.queryByTestId('decode-plain-language')).not.toBeInTheDocument();
  });

  // UX-2026-10-29-live-decode-phrases — grouped natural-language Live decode rows
  it('groups adjacent SIGMET tokens into natural-language phrase rows', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <DecodePanel
        pinned
        product="SIGMET"
        onSelect={onSelect}
        segments={[
          {
            start: 78,
            end: 80,
            code: 'TC',
            explanation: 'Tropical cyclone',
          },
          {
            start: 81,
            end: 86,
            code: 'IN-FA',
            explanation: 'Tropical cyclone (IN-FA)',
          },
          {
            start: 87,
            end: 90,
            code: 'OBS',
            explanation: 'Observed',
          },
          {
            start: 91,
            end: 93,
            code: 'AT',
            explanation: 'At (observation / forecast time)',
          },
          {
            start: 94,
            end: 99,
            code: '1800Z',
            explanation: 'Time 18:00 UTC',
          },
          {
            start: 100,
            end: 105,
            code: 'N1540',
            explanation: "Latitude 15°40' N",
          },
          {
            start: 106,
            end: 112,
            code: 'E15620',
            explanation: "Longitude 156°20' E",
          },
          {
            start: 113,
            end: 115,
            code: 'CB',
            explanation: 'Cumulonimbus',
          },
          {
            start: 116,
            end: 119,
            code: 'TOP',
            explanation: 'Top',
          },
          {
            start: 120,
            end: 125,
            code: 'FL510',
            explanation: 'Flight level 510',
          },
        ]}
        residuals={[]}
      />,
    );

    const rows = screen.getAllByTestId('decode-phrase-row');
    expect(rows).toHaveLength(3);
    expect(screen.getByText('TC IN-FA')).toBeInTheDocument();
    expect(screen.getByText('Tropical cyclone IN-FA')).toBeInTheDocument();
    expect(screen.getByText('OBS AT 1800Z N1540 E15620')).toBeInTheDocument();
    expect(
      screen.getByText("Observed at 18:00 UTC near 15°40'N 156°20'E"),
    ).toBeInTheDocument();
    expect(screen.getByText('CB TOP FL510')).toBeInTheDocument();
    expect(
      screen.getByText('Cumulonimbus top at flight level 510'),
    ).toBeInTheDocument();
    // Atomic gloss rows must not remain as separate list items.
    expect(
      screen.queryByText('At (observation / forecast time)'),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('Top')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /CB TOP FL510/i }));
    expect(onSelect).toHaveBeenCalledWith({
      start: 113,
      end: 125,
      code: 'CB TOP FL510',
    });
  });

  it('keeps one decode row per METAR token with numbered rows and charts', () => {
    render(
      <DecodePanel
        pinned
        product="METAR"
        defaultOpen
        reportText="METAR KJFK 121251Z 18004KT 10SM"
        segments={[
          { start: 0, end: 5, code: 'METAR', explanation: 'Report type' },
          { start: 6, end: 10, code: 'KJFK', explanation: 'Station KJFK' },
          {
            start: 19,
            end: 26,
            code: '18004KT',
            explanation: 'Wind from 180° at 4 kt',
          },
          {
            start: 27,
            end: 31,
            code: '10SM',
            explanation: 'Visibility 10 statute miles',
          },
        ]}
        residuals={[]}
      />,
    );
    expect(screen.getAllByTestId('decode-token-row')).toHaveLength(4);
    expect(screen.getByText('1.')).toBeInTheDocument();
    expect(screen.getByTestId('metar-decode-charts')).toBeInTheDocument();
    expect(screen.getByTestId('metar-token-strip')).toBeInTheDocument();
    expect(screen.queryByTestId('decode-phrase-row')).not.toBeInTheDocument();
  });
});
