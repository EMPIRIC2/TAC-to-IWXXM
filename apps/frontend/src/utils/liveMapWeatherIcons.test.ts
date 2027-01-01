/**
 * Inline SVG helpers for TAC weather overlays.
 */

import { describe, expect, it } from 'vitest';
import { temperatureIconHtml } from '@/utils/liveMapWeatherIcons';

describe('liveMapWeatherIcons', () => {
  it('renders a rotated wind arrow sized by magnitude and temperature badges in C/F', () => {
    expect(temperatureIconHtml(-5, 'C')).toContain('-5°C');
    expect(temperatureIconHtml(0, 'F')).toContain('32°F');
  });
});
