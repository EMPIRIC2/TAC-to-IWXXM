/**
 * Filter panel of the Live map page: ICAO region, product, period, and
 * "More filters" with WMO region, WMO sub-region and layers.
 * [Corpus: ui-style §Live map] [Corpus: product §F37]
 */

import type { ReactNode } from 'react';

import type { MapTimePreset } from '@/utils/liveMap';
import {
  LMP_ALL,
  LMP_ICAO_REGION,
  LMP_ICAO_REGION_TIP,
  LMP_LAYER_LABELS,
  LMP_LAYERS,
  LMP_MORE_FILTERS,
  LMP_PERIOD,
  LMP_PRODUCT,
  LMP_WMO_REGION,
  LMP_WMO_REGION_TIP,
  LMP_WMO_REGIONS,
  LMP_WMO_SUBREGION,
} from '@/utils/liveMapPageCopy';
import {
  LMP_ICAO_REGIONS,
  LMP_LAYER_IDS,
  LMP_PERIOD_OPTIONS,
  LMP_PRODUCTS,
  wmoSubregionOptions,
  type LmpFilters,
  type LmpLayer,
  type LmpOption,
} from '@/utils/liveMapPageFilters';
import { BetaTip } from '../BetaTip';

/**
 * Props for {@link LiveMapFilterPanel}.
 * @example
 * const _ = true;
 */
export interface LiveMapFilterPanelProps {
  /** Current filters. */
  filters: LmpFilters;
  /** Replace the filters. */
  onChange: (filters: LmpFilters) => void;
}

/**
 * Props for {@link FilterSelect}.
 * @example
 * const _ = true;
 */
interface FilterSelectProps {
  /** Select id and test id suffix. */
  id: string;
  /** Label content. */
  label: ReactNode;
  /** Current value. */
  value: string;
  /** Options. */
  options: readonly LmpOption[];
  /** Pick a value. */
  onChange: (value: string) => void;
}

/**
 * Labelled select.
 *
 * @param props - See {@link FilterSelectProps}
 */
function FilterSelect({ id, label, value, options, onChange }: FilterSelectProps) {
  return (
    <div>
      <label className="bp-lbl" htmlFor={id}>
        {label}
      </label>
      <select
        id={id}
        className="bp-in"
        value={value}
        data-testid={id}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** WMO region options in design order, with "All" second. */
const WMO_OPTIONS: LmpOption[] = Object.entries(LMP_WMO_REGIONS).map(
  ([value, label]) => ({
    value,
    label,
  }),
);
WMO_OPTIONS.splice(1, 0, { value: 'all', label: LMP_ALL });

/**
 * Filter panel.
 *
 * @param props.filters - Current filters
 * @param props.onChange - Replace the filters
 * @example
 * const _ = true;
 */
export function LiveMapFilterPanel({ filters, onChange }: LiveMapFilterPanelProps) {
  const set = (patch: Partial<LmpFilters>) => onChange({ ...filters, ...patch });
  const toggleLayer = (id: LmpLayer) => {
    const next = new Set(filters.layers);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    set({ layers: next });
  };
  return (
    <div id="map-filters" className="bp-panel lmp-filters" data-testid="map-filters">
      <div className="bp-grid">
        <FilterSelect
          id="map-filter-icao"
          label={<BetaTip tip={LMP_ICAO_REGION_TIP}>{LMP_ICAO_REGION}</BetaTip>}
          value={filters.icao}
          options={LMP_ICAO_REGIONS}
          onChange={(icao) => set({ icao })}
        />
        <FilterSelect
          id="map-filter-product"
          label={LMP_PRODUCT}
          value={filters.product}
          options={LMP_PRODUCTS}
          onChange={(product) => set({ product })}
        />
        <FilterSelect
          id="map-filter-period"
          label={LMP_PERIOD}
          value={filters.period}
          options={LMP_PERIOD_OPTIONS}
          onChange={(period) => set({ period: period as MapTimePreset })}
        />
      </div>
      <details className="lmp-more" data-testid="map-more-filters">
        <summary>{LMP_MORE_FILTERS}</summary>
        <div className="lmp-more__body">
          <div className="bp-grid">
            <FilterSelect
              id="map-filter-wmo"
              label={<BetaTip tip={LMP_WMO_REGION_TIP}>{LMP_WMO_REGION}</BetaTip>}
              value={filters.wmo}
              options={WMO_OPTIONS}
              onChange={(wmo) => set({ wmo, sub: 'all' })}
            />
            <FilterSelect
              id="map-filter-sub"
              label={LMP_WMO_SUBREGION}
              value={filters.sub}
              options={wmoSubregionOptions(filters.wmo)}
              onChange={(sub) => set({ sub })}
            />
          </div>
          <fieldset className="bp-fieldset lmp-layers">
            <legend className="bp-lbl">{LMP_LAYERS}</legend>
            {LMP_LAYER_IDS.map((id) => (
              <label key={id}>
                <input
                  type="checkbox"
                  className="bp-ck"
                  checked={filters.layers.has(id)}
                  data-testid={`map-layer-${id}`}
                  onChange={() => toggleLayer(id)}
                />
                {LMP_LAYER_LABELS[id]}
              </label>
            ))}
          </fieldset>
        </div>
      </details>
    </div>
  );
}
