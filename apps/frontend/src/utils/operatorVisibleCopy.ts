/**
 * Catalog of operator-visible string exports for guard scans.
 */
import type { OperatorVisibleCopyEntry } from '@/models/operatorCopy';
import { DECODE_VISUALS_NO_STATION } from '@/utils/decodeVisualsCopy';
import {
  LIVE_MAP_DISPLAY_MODES,
  LIVE_MAP_MODE_GROUP,
  LIVE_MAP_OVERLAY_SCALE,
  LIVE_MAP_SHOW_LATEST,
  LIVE_MAP_TEMP_C,
  LIVE_MAP_TEMP_F,
  LIVE_MAP_TEMP_UNIT,
} from '@/utils/liveMapModes';
import { LIVE_MAP_ACTIVE_EMPTY, LIVE_MAP_FILTER_ACTIVE } from '@/utils/liveMapValidity';
import * as C from './operatorVisibleCopyConsts';
import { BREAKDOWN_COPY_ENTRIES } from './breakdownCopy';
import { FORM_COPY_ENTRIES } from './convertFormCopy';
import { GUIDED_COPY_ENTRIES } from './convertGuidedCopy';
import { HAZARD_COPY_ENTRIES } from './convertHazardCopy';
import { workPagesCopyEntries } from './workPagesCopy';
import { CONVERSION_METADATA_COPY_ENTRIES } from './conversionMetadataCopyCatalog';
import { DECODE_VISUALS_COPY_ENTRIES } from './decodeVisualsCopyCatalog';
import { LIVE_MAP_COPY_ENTRIES } from './liveMapCopyCatalog';
import { collectReferencePagesCopy } from './referencePagesCopyCatalog';
import { SHELL_COPY_ENTRIES } from './shellCopyCatalog';
import { BETA_PAGES_COPY_CATALOG } from './betaPagesCopyCatalog';

export type { OperatorVisibleCopyEntry } from '@/models/operatorCopy';

/**
 * Collect operator-visible copy entries for guard scans.
 * @example
 * const _ = true;
 */
export function collectOperatorVisibleCopy(): OperatorVisibleCopyEntry[] {
  const entries: OperatorVisibleCopyEntry[] = [
    { id: 'help.one-pager-url', text: C.OPERATOR_ONE_PAGER_URL },
    { id: 'help.handbook-url', text: C.OPERATOR_HANDBOOK_URL },
    ...DECODE_VISUALS_COPY_ENTRIES,
    ...LIVE_MAP_COPY_ENTRIES,
    {
      id: 'site-terms.title',
      text: C.SITE_TERMS_TITLE,
    },
    {
      id: 'site-terms.body',
      text: C.SITE_TERMS_BODY,
    },
    {
      id: 'site-terms.checkbox',
      text: C.SITE_TERMS_CHECKBOX,
    },
    {
      id: 'site-terms.continue',
      text: C.SITE_TERMS_CONTINUE,
    },
    ...CONVERSION_METADATA_COPY_ENTRIES,
    ...SHELL_COPY_ENTRIES,
    ...workPagesCopyEntries(),
    ...BREAKDOWN_COPY_ENTRIES,
    ...FORM_COPY_ENTRIES,
    ...HAZARD_COPY_ENTRIES,
    ...GUIDED_COPY_ENTRIES,
    ...collectReferencePagesCopy(),
    ...BETA_PAGES_COPY_CATALOG,
    { id: 'decode-visuals.no-station', text: DECODE_VISUALS_NO_STATION },
    { id: 'live-map.filter-active', text: LIVE_MAP_FILTER_ACTIVE },
    { id: 'live-map.active-empty', text: LIVE_MAP_ACTIVE_EMPTY },
    { id: 'live-map.mode-group', text: LIVE_MAP_MODE_GROUP },
    ...LIVE_MAP_DISPLAY_MODES.map((mode) => ({
      id: `live-map.mode.${mode.id}`,
      text: mode.label,
    })),
    { id: 'live-map.show-latest', text: LIVE_MAP_SHOW_LATEST },
    { id: 'live-map.overlay-scale', text: LIVE_MAP_OVERLAY_SCALE },
    { id: 'live-map.temp-unit', text: LIVE_MAP_TEMP_UNIT },
    { id: 'live-map.temp-c', text: LIVE_MAP_TEMP_C },
    { id: 'live-map.temp-f', text: LIVE_MAP_TEMP_F },
  ];

  for (const item of C.STORAGE_INVENTORY) {
    entries.push({
      id: `privacy.inventory.${item.kind}`,
      text: item.purpose,
    });
  }

  for (const example of C.EXAMPLES) {
    entries.push({
      id: `examples.${example.id}.label`,
      text: example.label,
    });
  }

  return entries;
}
