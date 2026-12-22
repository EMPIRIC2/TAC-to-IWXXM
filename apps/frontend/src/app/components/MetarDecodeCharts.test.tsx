/**
 * METAR field chart cards (F9).
 */

import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MetarDecodeCharts } from './MetarDecodeCharts';
import type { MetarFieldMetric } from '@/utils/metarDecodeMetrics';

describe('MetarDecodeCharts', () => {
  it('S — renders summary cards for each metric', () => {
    const metrics: MetarFieldMetric[] = [
      {
        kind: 'wind',
        code: '18004KT',
        title: 'Wind',
        primary: 'from 180° at 4 kt',
        windDegrees: 180,
      },
      {
        kind: 'visibility',
        code: '10SM',
        title: 'Visibility',
        primary: '10',
        secondary: 'statute miles',
        barPercent: 100,
      },
    ];
    render(<MetarDecodeCharts metrics={metrics} />);
    expect(screen.getByTestId('metar-decode-charts')).toBeInTheDocument();
    expect(screen.getByTestId('metar-chart-wind')).toBeInTheDocument();
    expect(screen.getByTestId('metar-wind-compass')).toBeInTheDocument();
    expect(screen.getByTestId('metar-chart-visibility')).toBeInTheDocument();
    expect(screen.getAllByTestId('metar-chart-bar').length).toBeGreaterThanOrEqual(1);
  });

  it('F — returns null when metrics are empty', () => {
    const { container } = render(<MetarDecodeCharts metrics={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('V+ — variable wind without compass renders variable label', () => {
    render(
      <MetarDecodeCharts
        metrics={[
          {
            kind: 'wind',
            code: 'VRB03KT',
            title: 'Wind',
            primary: 'Variable at 3 kt',
            windDegrees: null,
          },
        ]}
      />,
    );
    expect(screen.getByText(/Variable direction/i)).toBeInTheDocument();
    expect(screen.queryByTestId('metar-wind-compass')).not.toBeInTheDocument();
  });

  it('V+ — omits secondary line and clamps bar fill width', () => {
    const { container } = render(
      <MetarDecodeCharts
        metrics={[
          {
            kind: 'temperature',
            code: 'M05/M10',
            title: 'Temperature',
            primary: '-5°C',
            barPercent: 150,
          },
        ]}
      />,
    );
    expect(screen.queryByText('dew')).not.toBeInTheDocument();
    const bar = container.querySelector(
      '[data-testid="metar-chart-bar"]',
    ) as HTMLElement;
    expect(bar?.style.width).toBe('100%');
  });
});
