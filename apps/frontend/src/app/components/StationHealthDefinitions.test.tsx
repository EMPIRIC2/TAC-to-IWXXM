/**
 * TC-SH-005 - definitions drawer.
 */
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StationHealthDefinitions } from './StationHealthDefinitions';

describe('StationHealthDefinitions', () => {
  it('lists metrics and the grading notes inside one drawer', () => {
    render(
      <StationHealthDefinitions
        metrics={[
          {
            id: 'metar_availability',
            label: 'METAR availability',
            description: 'desc',
            higher_is_better: true,
          },
        ]}
      />,
    );
    expect(screen.getByTestId('station-health-definitions')).toBeInTheDocument();
    expect(
      screen.getByTestId('station-health-metric-metar_availability'),
    ).toHaveTextContent('METAR availability');
    expect(screen.getByTestId('station-health-score-help')).toBeInTheDocument();
  });
});
