/**
 * Dense station card summary pieces (F37).
 */

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  LIVE_MAP_CHIP_TREND_AGREES,
  StationDrilldownChips,
  StationDrilldownKeyGrid,
} from './StationDrilldownSummary';
import {
  metarSlotCounts,
  slotChipText,
  stationKeyCells,
} from '@/utils/liveMapStationCard';

const NOW = Date.parse('2026-12-08T13:00:00Z');

describe('stationKeyCells', () => {
  it('fills eight cells and dashes missing groups', () => {
    const cells = stationKeyCells(
      'METAR TTPP 081200Z 09012KT 9999 FEW018 28/24 Q1012 NOSIG',
      '2026-12-08T12:00:00Z',
      NOW,
    );
    expect(cells.map((cell) => cell.id)).toEqual([
      'wind',
      'vis',
      'weather',
      'cloud',
      'temp',
      'qnh',
      'obs',
      'trend',
    ]);
    expect(cells[6]?.value).toBe('12:00Z · 1 h');
    const empty = stationKeyCells(undefined, undefined, NOW);
    expect(empty.every((cell) => cell.value === '—')).toBe(true);
  });

  it('formats slot chips and reads tier-1 rows', () => {
    expect(slotChipText(null)).toBeNull();
    expect(slotChipText({ numerator: 1, denominator: 0 })).toBeNull();
    expect(slotChipText({ numerator: 5, denominator: 6 })).toBe(
      'METAR slots 5/6 (6 h)',
    );
    expect(metarSlotCounts([])).toBeNull();
    expect(metarSlotCounts([{ id: 'metar_availability', band: 'ok' }])).toBeNull();
    expect(
      metarSlotCounts([
        { id: 'metar_availability', band: 'ok', numerator: 2, denominator: 6 },
      ]),
    ).toEqual({ numerator: 2, denominator: 6 });
  });
});

describe('grid and chips', () => {
  it('marks a stale observation and shows the agreeing trend chip', () => {
    render(
      <StationDrilldownKeyGrid
        metarTac="METAR TTPP 081000Z 09012KT 9999 FEW018 28/24 Q1012"
        observedAt="2026-12-08T10:00:00Z"
        nowMs={NOW}
      />,
    );
    expect(screen.getByTestId('live-map-station-key-obs').className).toContain(
      'text-red-600',
    );
    render(
      <StationDrilldownChips
        speciCount={0}
        trend={{ metarTrend: 'NOSIG', tafOutlook: 'nosig', differs: false }}
        slots={null}
      />,
    );
    expect(screen.getByTestId('live-map-station-chip-trend')).toHaveTextContent(
      LIVE_MAP_CHIP_TREND_AGREES,
    );
  });
});
