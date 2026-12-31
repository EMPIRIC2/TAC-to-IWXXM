/** Text of the Live map page. */
import type { OperatorVisibleCopyEntry } from '@/models/operatorCopy';
import * as C from './operatorVisibleCopyConsts';

/** Text of the Live map page. */
export const LIVE_MAP_COPY_ENTRIES: OperatorVisibleCopyEntry[] = [
  { id: 'live-map.canvas', text: C.LIVE_MAP_CANVAS },
  { id: 'live-map.notice', text: C.LIVE_MAP_NOTICE },
  ...C.LIVE_MAP_VIEWS.map((view) => ({
    id: `live-map.view.${view.id}`,
    text: view.label,
  })),
  ...C.LIVE_MAP_PRODUCTS.map((product) => ({
    id: `live-map.product.${product}`,
    text: C.productLabel(product),
  })),
  { id: 'live-map.zoom-hint', text: C.LIVE_MAP_ZOOM_HINT },
  { id: 'live-map.loading', text: C.LIVE_MAP_LOADING },
  { id: 'live-map.refreshing', text: C.LIVE_MAP_REFRESHING },
  { id: 'live-map.empty', text: C.LIVE_MAP_EMPTY },
  { id: 'live-map.no-time', text: C.LIVE_MAP_NO_TIME },
  { id: 'live-map.layers-off', text: C.LIVE_MAP_LAYERS_OFF },
  { id: 'live-map.space', text: C.LIVE_MAP_SPACE },
  { id: 'live-map.error', text: C.LIVE_MAP_ERROR },
  { id: 'live-map.tac', text: C.LIVE_MAP_TAC },
  { id: 'live-map.issue-copy', text: C.LIVE_MAP_ISSUE_COPY },
  { id: 'live-map.send-to-converter', text: C.LIVE_MAP_SEND_TO_CONVERTER },
  { id: 'live-map.all-countries', text: C.LIVE_MAP_ALL_COUNTRIES },
  { id: 'live-map.all-regions', text: C.LIVE_MAP_ALL_REGIONS },
  { id: 'live-map.last-hour', text: C.LIVE_MAP_LAST_HOUR },
  { id: 'live-map.last-3-hours', text: C.LIVE_MAP_LAST_3_HOURS },
  { id: 'live-map.last-6-hours', text: C.LIVE_MAP_LAST_6_HOURS },
  { id: 'live-map.last-12-hours', text: C.LIVE_MAP_LAST_12_HOURS },
  { id: 'live-map.full-window', text: C.LIVE_MAP_FULL_WINDOW },
  { id: 'live-map.filter-country', text: C.LIVE_MAP_FILTER_COUNTRY },
  { id: 'live-map.filter-region', text: C.LIVE_MAP_FILTER_REGION },
  { id: 'live-map.filter-time', text: C.LIVE_MAP_FILTER_TIME },
  { id: 'live-map.filter-phenomenon', text: C.LIVE_MAP_FILTER_PHENOMENON },
  ...C.LIVE_MAP_PHENOMENA.map((item) => ({
    id: `live-map.phenomenon.${item.id}`,
    text: item.label,
  })),
  { id: 'live-map.tac-overlays', text: C.LIVE_MAP_TAC_OVERLAYS },
  { id: 'live-map.tac-overlay-empty', text: C.LIVE_MAP_TAC_OVERLAY_EMPTY },
  { id: 'live-map.cluster-pick', text: C.LIVE_MAP_CLUSTER_PICK },
  { id: 'live-map.cluster-count', text: C.LIVE_MAP_CLUSTER_COUNT },
  ...C.TAC_OVERLAY_LAYERS.map((layer) => ({
    id: `live-map.tac-overlay.${layer.id}`,
    text: layer.label,
  })),
  { id: 'live-map.panel', text: C.LIVE_MAP_PANEL },
];
