/**
 * TC-SH-016 / TC-SH-017 - filter bar search box and typeahead.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  StationHealthFilterBar,
  type StationHealthFilterValues,
} from './StationHealthFilterBar';

const fetchStationHealthStationSearch = vi.fn();
vi.mock('@/utils/stationHealthApi', () => ({
  fetchStationHealthStationSearch: (...args: unknown[]) =>
    fetchStationHealthStationSearch(...args),
}));

const values: StationHealthFilterValues = {
  search: '',
  windowKey: '6h',
  product: 'all',
  grade: 'all',
  region: 'all',
};

function setup(overrides: Partial<StationHealthFilterValues> = {}) {
  const onChange = vi.fn();
  const onPickStation = vi.fn();
  render(
    <StationHealthFilterBar
      values={{ ...values, ...overrides }}
      onChange={onChange}
      onPickStation={onPickStation}
    />,
  );
  return { onChange, onPickStation };
}

describe('StationHealthFilterBar', () => {
  beforeEach(() => {
    fetchStationHealthStationSearch.mockReset();
    fetchStationHealthStationSearch.mockResolvedValue({
      stations: [
        { icao: 'TTPP', name: 'Piarco Intl', wmo_region: 'IV', overall_grade: 'A' },
        { icao: 'TTCP', name: null, wmo_region: null, overall_grade: null },
      ],
    });
  });

  it('patches filters from the selects and the search box', async () => {
    const user = userEvent.setup();
    const { onChange } = setup();
    await user.selectOptions(screen.getByTestId('station-health-window'), '1d');
    await user.selectOptions(screen.getByTestId('station-health-product'), 'taf');
    await user.selectOptions(screen.getByTestId('station-health-grade'), 'C');
    await user.selectOptions(screen.getByTestId('station-health-region'), 'VI');
    await user.type(screen.getByTestId('station-health-station-search'), 'T');
    expect(onChange).toHaveBeenCalledWith({ windowKey: '1d' });
    expect(onChange).toHaveBeenCalledWith({ product: 'taf' });
    expect(onChange).toHaveBeenCalledWith({ grade: 'C' });
    expect(onChange).toHaveBeenCalledWith({ region: 'VI' });
    expect(onChange).toHaveBeenCalledWith({ search: 'T' });
    expect(screen.getByTestId('station-health-station-search')).toHaveAttribute(
      'placeholder',
      'ICAO, name or list: TTPP, MZBZ, MK*',
    );
  });

  it('shows suggestions on focus and picks one by click', async () => {
    const user = userEvent.setup();
    const { onPickStation } = setup({ search: 'tt' });
    await user.click(screen.getByTestId('station-health-station-search'));
    await waitFor(() => {
      expect(
        screen.getByTestId('station-health-station-suggestions'),
      ).toBeInTheDocument();
    });
    expect(
      screen.getByTestId('station-health-station-suggestion-TTPP'),
    ).toHaveTextContent('Piarco Intl');
    expect(
      screen.getByTestId('station-health-station-suggestion-TTPP'),
    ).toHaveTextContent('Region IV · A');
    expect(
      screen.getByTestId('station-health-station-suggestion-TTCP'),
    ).toHaveTextContent('TTCP');
    await user.click(screen.getByTestId('station-health-station-suggestion-TTCP'));
    expect(onPickStation).toHaveBeenCalledWith('TTCP');
    expect(
      screen.queryByTestId('station-health-station-suggestions'),
    ).not.toBeInTheDocument();
  });

  it('picks the first suggestion with Enter and closes with Escape', async () => {
    const user = userEvent.setup();
    const { onPickStation } = setup({ search: 'tt' });
    const input = screen.getByTestId('station-health-station-search');
    await user.click(input);
    await user.keyboard('{Enter}');
    expect(onPickStation).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(
        screen.getByTestId('station-health-station-suggestions'),
      ).toBeInTheDocument();
    });
    await user.keyboard('{Escape}');
    expect(
      screen.queryByTestId('station-health-station-suggestions'),
    ).not.toBeInTheDocument();
    await user.click(input);
    await waitFor(() => {
      expect(
        screen.getByTestId('station-health-station-suggestions'),
      ).toBeInTheDocument();
    });
    await user.keyboard('{Enter}');
    expect(onPickStation).toHaveBeenCalledWith('TTPP');
  });

  it('closes the list when focus leaves the search block but not when it stays inside', async () => {
    const user = userEvent.setup();
    setup({ search: 'tt' });
    await user.click(screen.getByTestId('station-health-station-search'));
    await waitFor(() => {
      expect(
        screen.getByTestId('station-health-station-suggestions'),
      ).toBeInTheDocument();
    });
    await user.tab();
    expect(
      screen.getByTestId('station-health-station-suggestions'),
    ).toBeInTheDocument();
    await user.click(screen.getByTestId('station-health-window'));
    await waitFor(() => {
      expect(
        screen.queryByTestId('station-health-station-suggestions'),
      ).not.toBeInTheDocument();
    });
  });
});
