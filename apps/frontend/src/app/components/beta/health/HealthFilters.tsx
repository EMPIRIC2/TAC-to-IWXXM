/**
 * Station health filter panel: ICAO region, WMO region, country, group,
 * product and Clear filters.
 * [Corpus: ui-style §Filters] [Corpus: fr FR-090..FR-097]
 */

import { Button } from '@/app/components/ui/button';
import { SH, SH_ICAO_REGIONS, SH_WMO_REGIONS } from '@/utils/stationHealthPageCopy';
import type { HealthFilters as Filters } from '@/utils/stationHealthPageModel';
import { HEALTH_FILTERS_ID } from './healthDom';

/**
 * Props for {@link HealthFilters}.
 * @example
 * const _ = true;
 */
export interface HealthFiltersProps {
  /** Filter values. */
  filters: Filters;
  /** Change one filter. */
  onChange: (key: keyof Filters, value: string) => void;
  /** Product: metar, taf or empty. */
  product: string;
  /** Change the product. */
  onProduct: (value: string) => void;
  /** Country names. */
  countries: readonly string[];
  /** Whether a CMO member list is set. */
  cmoConfigured: boolean;
  /** Clear every filter. */
  onClear: () => void;
}

/**
 * Filter panel.
 *
 * @param props - See {@link HealthFiltersProps}
 * @example
 * const _ = true;
 */
export function HealthFilters({
  filters,
  onChange,
  product,
  onProduct,
  countries,
  cmoConfigured,
  onClear,
}: HealthFiltersProps) {
  return (
    <div
      id={HEALTH_FILTERS_ID}
      className="bp-panel"
      style={{ padding: 'calc(16 * var(--px))' }}
      data-testid="health-filters"
    >
      <div className="bp-grid" data-testid="health-filters-grid">
        <div>
          <label className="bp-lbl" htmlFor="health-f-icao">
            {SH.icaoRegion}
          </label>
          <select
            id="health-f-icao"
            className="bp-in"
            value={filters.icao}
            onChange={(e) => onChange('icao', e.target.value)}
            data-testid="health-filter-icao"
          >
            <option value="">{SH.all}</option>
            {SH_ICAO_REGIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="bp-lbl" htmlFor="health-f-wmo">
            {SH.wmoRegion}
          </label>
          <select
            id="health-f-wmo"
            className="bp-in"
            value={filters.wmo}
            onChange={(e) => onChange('wmo', e.target.value)}
            data-testid="health-filter-wmo"
          >
            <option value="">{SH.all}</option>
            {SH_WMO_REGIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="bp-lbl" htmlFor="health-f-country">
            {SH.country}
          </label>
          <select
            id="health-f-country"
            className="bp-in"
            value={filters.country}
            onChange={(e) => onChange('country', e.target.value)}
            data-testid="health-filter-country"
          >
            <option value="">{SH.all}</option>
            {countries.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="bp-lbl" htmlFor="health-f-group">
            {SH.group}
          </label>
          <select
            id="health-f-group"
            className="bp-in"
            value={filters.group}
            onChange={(e) => onChange('group', e.target.value)}
            aria-describedby={cmoConfigured ? undefined : 'health-f-group-hint'}
            data-testid="health-filter-group"
          >
            <option value="">{SH.allStations}</option>
            <option value="cmo">{SH.cmoMembers}</option>
          </select>
        </div>
        <div>
          <label className="bp-lbl" htmlFor="health-f-product">
            {SH.product}
          </label>
          <select
            id="health-f-product"
            className="bp-in"
            value={product}
            onChange={(e) => onProduct(e.target.value)}
            data-testid="health-filter-product"
          >
            <option value="">{SH.products.both}</option>
            <option value="metar">{SH.products.metar}</option>
            <option value="taf">{SH.products.taf}</option>
          </select>
        </div>
        <Button variant="ghost" onClick={onClear} data-testid="health-filters-clear">
          {SH.clearFilters}
        </Button>
      </div>
      {cmoConfigured ? null : (
        <p
          id="health-f-group-hint"
          className="bp-hint"
          style={{ margin: 'calc(8 * var(--px)) 0 0' }}
          data-testid="health-filter-group-hint"
        >
          {SH.cmoToConfirm}
        </p>
      )}
    </div>
  );
}
