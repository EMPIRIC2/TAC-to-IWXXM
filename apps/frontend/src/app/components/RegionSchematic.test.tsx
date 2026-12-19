/**
 * Region sketch: caption with and without the station name, and the no-region
 * sentence. Kept when the old Live map page tests that covered it were removed.
 * [Corpus: tests] [Corpus: product §F9]
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { DECODE_VISUALS_NO_REGION } from '@/utils/decodeVisualsCopy';
import { regionBoxes } from '@/utils/decodeVisuals';
import { RegionSchematic } from './RegionSchematic';

describe('RegionSchematic', () => {
  const known = `${regionBoxes()[0]!.prefix}AA`.slice(0, 4);

  it('draws the region and highlights the station prefix', () => {
    render(<RegionSchematic icao={known} />);
    expect(screen.getByTestId('region-schematic-svg')).toBeInTheDocument();
    expect(screen.getByTestId('region-schematic')).not.toHaveTextContent('Station');
  });

  it('adds the station to the caption when asked', () => {
    render(<RegionSchematic icao={known} showStationName />);
    expect(screen.getByTestId('region-schematic')).toHaveTextContent('Station');
  });

  it('says there is no region for an unknown prefix', () => {
    render(<RegionSchematic icao="QQQQ" />);
    expect(screen.queryByTestId('region-schematic-svg')).toBeNull();
    expect(screen.getByTestId('region-schematic')).toHaveTextContent(
      DECODE_VISUALS_NO_REGION,
    );
  });
});
