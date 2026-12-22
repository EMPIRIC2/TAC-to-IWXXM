/**
 * Product layer chips for the live map control bar. [Corpus: product §F37]
 */

import { pinColor, productLabel } from '@/utils/liveMap';

/**
 * Props for one chip group.
 * @example
 * const _ = true;
 */
export type LiveMapLayerChipsProps = {
  label: string;
  products: readonly string[];
  off: ReadonlySet<string>;
  setOff: (next: Set<string>) => void;
  /** Show a colour swatch inside each chip (Product layers mode). */
  swatch?: boolean;
};

/**
 * Toggle chips for a group of products; every existing `layer-*` test id stays.
 *
 * @param props - Group label, products, off set and setter
 * @example
 * const _ = true;
 */
export function LiveMapLayerChips({
  label,
  products,
  off,
  setOff,
  swatch = false,
}: LiveMapLayerChipsProps) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className="text-[11px] font-semibold tracking-wide text-gray-400 uppercase">
        {label}
      </span>
      {products.map((product) => {
        const on = !off.has(product);
        const color = pinColor(product);
        return (
          <label
            key={product}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition ${
              on
                ? 'border-transparent text-white shadow-sm'
                : 'border-gray-200 bg-gray-50 text-gray-500 hover:border-gray-300 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-400'
            }`}
            style={on ? { backgroundColor: color } : undefined}
          >
            <input
              type="checkbox"
              className="sr-only"
              checked={on}
              data-testid={`layer-${product}`}
              onChange={() => {
                const next = new Set(off);
                if (next.has(product)) {
                  next.delete(product);
                } else {
                  next.add(product);
                }
                setOff(next);
              }}
            />
            {swatch ? (
              <span
                aria-hidden="true"
                data-testid={`swatch-${product}`}
                className={`inline-block h-2 w-2 rounded-full ${on ? 'bg-white' : ''}`}
                style={on ? undefined : { backgroundColor: color }}
              />
            ) : null}
            {productLabel(product)}
          </label>
        );
      })}
    </span>
  );
}
