/**
 * Decode TAC for live map station drill-down (F9). [Corpus: product §F9]
 */
/* eslint-disable react-hooks/set-state-in-effect */

import { useEffect, useState } from 'react';
import { decodeTac, type DecodeTacResponse } from '@/utils/api';

/**
 * Decode fetch state for one drill-down product section.
 *
 * @example
 * const _ = true;
 */
export type LiveMapDecodeState = {
  loading: boolean;
  error: string | null;
  result: DecodeTacResponse | null;
};

const EMPTY: LiveMapDecodeState = { loading: false, error: null, result: null };

/**
 * Decode one TAC when the operator opens a product section.
 *
 * @param tac - Report text
 * @param product - Product id
 * @param enabled - Fetch when true
 * @example
 * const _ = true;
 */
export function useLiveMapStationDecode(
  tac: string | undefined,
  product: string | undefined,
  enabled: boolean,
): LiveMapDecodeState {
  const [state, setState] = useState<LiveMapDecodeState>(EMPTY);

  useEffect(() => {
    if (!enabled || !tac?.trim() || !product?.trim()) {
      return undefined;
    }
    const controller = new AbortController();
    setState({ loading: true, error: null, result: null });
    decodeTac({
      manualText: tac,
      product,
      signal: controller.signal,
    })
      .then((result) => {
        setState({ loading: false, error: null, result });
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') {
          return;
        }
        const message = reason instanceof Error ? reason.message : 'Decode failed';
        setState({ loading: false, error: message, result: null });
      });
    return () => controller.abort();
  }, [enabled, tac, product]);

  return state;
}
