/** Text of the conversion metadata that an operator can add to a download. */
import type { OperatorVisibleCopyEntry } from '@/models/operatorCopy';
import * as C from './operatorVisibleCopyConsts';

/** Text of the conversion metadata that an operator can add to a download. */
export const CONVERSION_METADATA_COPY_ENTRIES: OperatorVisibleCopyEntry[] = [
  {
    id: 'conversion-metadata.toggle-label',
    text: C.CONVERSION_METADATA_TOGGLE_LABEL,
  },
  {
    id: 'conversion-metadata.toggle-help',
    text: C.CONVERSION_METADATA_TOGGLE_HELP,
  },
  {
    id: 'conversion-metadata.checklist-heading',
    text: C.CONVERSION_METADATA_CHECKLIST_HEADING,
  },
  {
    id: 'conversion-metadata.checklist-libraries',
    text: C.CONVERSION_METADATA_CHECKLIST_LIBRARIES,
  },
  {
    id: 'conversion-metadata.checklist-yaml-hashes',
    text: C.CONVERSION_METADATA_CHECKLIST_YAML_HASHES,
  },
  {
    id: 'conversion-metadata.checklist-convert-context',
    text: C.CONVERSION_METADATA_CHECKLIST_CONVERT_CONTEXT,
  },
  {
    id: 'conversion-metadata.checklist-operator',
    text: C.CONVERSION_METADATA_CHECKLIST_OPERATOR,
  },
  {
    id: 'conversion-metadata.checklist-lint',
    text: C.CONVERSION_METADATA_CHECKLIST_LINT,
  },
  {
    id: 'conversion-metadata.checklist-tac-fingerprint',
    text: C.CONVERSION_METADATA_CHECKLIST_TAC_FINGERPRINT,
  },
  {
    id: 'conversion-metadata.checklist-mapping-bridge',
    text: C.CONVERSION_METADATA_CHECKLIST_MAPPING_BRIDGE,
  },
  {
    id: 'conversion-metadata.placeholder-yaml',
    text: C.CONVERSION_METADATA_PLACEHOLDER_YAML,
  },
  {
    id: 'conversion-metadata.placeholder-lint',
    text: C.CONVERSION_METADATA_PLACEHOLDER_LINT,
  },
  {
    id: 'conversion-metadata.lint-batch-note',
    text: C.CONVERSION_METADATA_LINT_BATCH_NOTE,
  },
  {
    id: 'conversion-metadata.placeholder-mapping',
    text: C.CONVERSION_METADATA_PLACEHOLDER_MAPPING,
  },
];
