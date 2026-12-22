/**
 * Latest METAR / TAF block with lint and IWXXM ticks (F37 / F10).
 */

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { reportTicks } from '@/utils/liveMapStationCard';
import { StationDrilldownReportSection } from './StationDrilldownReportSection';

describe('reportTicks', () => {
  it('reports lint and IWXXM state only when the cache carries them', () => {
    expect(reportTicks({ observed_at: 't', tac: 'X' })).toEqual([]);
    expect(
      reportTicks({ observed_at: 't', tac: 'X', issues: [], iwxxm: '<x/>' }),
    ).toEqual([
      { id: 'lint', text: 'Lint ✓', ok: true },
      { id: 'iwxxm', text: 'IWXXM ✓', ok: true },
    ]);
    expect(
      reportTicks({ observed_at: 't', tac: 'X', issues: ['a'], iwxxm: null }),
    ).toEqual([
      { id: 'lint', text: 'Lint: 1 issue', ok: false },
      { id: 'iwxxm', text: 'IWXXM pending', ok: false },
    ]);
    expect(
      reportTicks({ observed_at: 't', tac: 'X', issues: ['a', 'b'] })[0]?.text,
    ).toBe('Lint: 2 issues');
  });
});

describe('StationDrilldownReportSection', () => {
  it('renders the mono block, ticks and actions', async () => {
    const onDecode = vi.fn();
    const onLoad = vi.fn();
    const user = userEvent.setup();
    render(
      <StationDrilldownReportSection
        title="Latest METAR"
        testId="live-map-drill-metar"
        report={{ observed_at: '2026-12-08T12:00:00Z', tac: 'METAR TTPP', issues: [] }}
        decodeOpen
        onDecode={onDecode}
        onLoad={onLoad}
      />,
    );
    expect(screen.getByTestId('live-map-drill-metar-tick-lint')).toHaveTextContent(
      'Lint',
    );
    expect(screen.getByTestId('live-map-drill-metar-tac')).toHaveTextContent(
      'METAR TTPP',
    );
    await user.click(screen.getByTestId('live-map-drill-metar-decode'));
    await user.click(screen.getByTestId('live-map-drill-metar-send'));
    expect(onDecode).toHaveBeenCalled();
    expect(onLoad).toHaveBeenCalledWith('METAR TTPP');
  });

  it('shows the empty copy and tolerates a missing stamp and handler', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <StationDrilldownReportSection
        title="Latest TAF"
        testId="live-map-drill-taf"
        report={null}
        decodeOpen={false}
        onDecode={vi.fn()}
      />,
    );
    expect(screen.getByTestId('live-map-drill-taf')).toHaveTextContent(/No report/);
    rerender(
      <StationDrilldownReportSection
        title="Latest TAF"
        testId="live-map-drill-taf"
        report={{ observed_at: '', tac: 'TAF TTPP', issues: ['x'] }}
        decodeOpen={false}
        onDecode={vi.fn()}
      />,
    );
    expect(screen.getByTestId('live-map-drill-taf')).not.toHaveTextContent('UTC');
    expect(screen.getByTestId('live-map-drill-taf-tick-lint')).toHaveClass(
      'text-amber-800',
    );
    await user.click(screen.getByTestId('live-map-drill-taf-send'));
  });
});
