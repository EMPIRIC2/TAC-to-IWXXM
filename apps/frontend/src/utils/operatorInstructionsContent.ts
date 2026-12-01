/**
 * Operator Convert Help sections (UJ-054 / UJ-088 deepen).
 *
 * Plain language only — no planning ids. [Corpus: product §F7] [Corpus: ui-style]
 */

/**
 * Stable id for one Convert Help section.
 * @example
 * const _ = true;
 */
export type OperatorInstructionSectionId =
  | 'quick-path'
  | 'paste-tac'
  | 'product-pick'
  | 'soft-preview'
  | 'convert-vs-validate'
  | 'bulletin-date'
  | 'caribbean-pitfalls';

/**
 * One Convert Help section (title + body lines).
 * @example
 * const _ = true;
 */
export interface OperatorInstructionSection {
  id: OperatorInstructionSectionId;
  title: string;
  /** Ordered body paragraphs or bullets shown under the title. */
  body: readonly string[];
}

/** Required Help topics — unit tests fail closed if any id is missing. */
export const REQUIRED_OPERATOR_INSTRUCTION_IDS: readonly OperatorInstructionSectionId[] =
  [
    'quick-path',
    'paste-tac',
    'product-pick',
    'soft-preview',
    'convert-vs-validate',
    'bulletin-date',
    'caribbean-pitfalls',
  ] as const;

export const OPERATOR_HELP_DIALOG_TITLE = 'How to use Convert';

export const OPERATOR_HELP_DIALOG_INTRO =
  'Short instructions for turning TAC into downloadable IWXXM. Open Help anytime to read them again.';

export const OPERATOR_HELP_ONE_PAGER_LINK_LABEL = 'Open full one-pager';

export const OPERATOR_HELP_GOT_IT_LABEL = 'Got it';

/**
 * Canonical in-app Help sections for Convert.
 */
export const OPERATOR_INSTRUCTION_SECTIONS: readonly OperatorInstructionSection[] = [
  {
    id: 'quick-path',
    title: 'Quick path',
    body: [
      'Paste a TAC report, or drop a file. Optional: try an example chip for METAR, TAF, SIGMET, or volcanic ash.',
      'Select Convert when the preview looks right. Download latest when the bulletin is valid.',
    ],
  },
  {
    id: 'paste-tac',
    title: 'Paste tips',
    body: [
      'You may paste a WMO abbreviated heading above the report (for example SAXX31 TNCM 081200 before a METAR). The converter strips the heading when it can.',
      'End each report with = when the format requires it. Keep product type (METAR, SPECI, TAF) consistent with the heading TT letters.',
      'Validate IWXXM needs XML that starts with <. If you paste TAC there, the app asks you to convert first.',
    ],
  },
  {
    id: 'product-pick',
    title: 'Product selection',
    body: [
      'Set the product type on the toolbar to match the TAC you pasted (METAR, SPECI, TAF, SIGMET, and related products).',
      'Wrong product selection yields wrong IWXXM structure. Use an example chip when you want a known-good sample for that product.',
    ],
  },
  {
    id: 'soft-preview',
    title: 'Soft preview vs Convert',
    body: [
      'Soft preview (when enabled) is a best-effort decode and IWXXM sketch while you edit. It is guidance only.',
      'Soft preview and live IWXXM preview never mean full Validate passed. They do not run the full XSD and Schematron gate alone.',
      'Soft preview never means ready to publish. Always run Convert for the file you will archive or distribute, then Validate IWXXM on the XML when you need a full pass.',
    ],
  },
  {
    id: 'convert-vs-validate',
    title: 'Convert vs Validate IWXXM',
    body: [
      'Convert turns TAC into IWXXM XML and runs checks on that path.',
      'Validate IWXXM checks existing IWXXM XML. Do not paste TAC into Validate — convert first, then validate the XML output.',
      'A soft or live preview Pass is not the same as Validate Valid. When Validate reports failures, the Conversion / validation log shows them in red.',
      'Status Needs attention or Do not publish means do not distribute that file until you fix the listed problems.',
    ],
  },
  {
    id: 'bulletin-date',
    title: 'Bulletin date and time',
    body: [
      'TAC day groups (ddhhmm) need a calendar month and year. Convert uses the current UTC date when you do not supply a bulletin date.',
      'For archived bulletins, pass bulletin_date as YYYY-MM-DD (API or file convert forms) so day stamps land in the correct month. When the TAC day would fall after that date, conversion uses the previous month so issue times are never in the future. A day that cannot fall in the resolved month fails conversion.',
      'Bulletin time comes from the TAC groups themselves; the bulletin date only anchors the month and year.',
    ],
  },
  {
    id: 'caribbean-pitfalls',
    title: 'Common pitfalls',
    body: [
      'Wind and visibility units must match the TAC (for example KT vs MPS). Mismatched units fail checks or produce wrong IWXXM.',
      'ICAO annex3 profiles may omit national remarks after RMK from IWXXM. United States profiles may keep remarks. Pick the profile your centre expects.',
      'When output validation warns (including OUTPUT_VALIDATION_WARNING), download stays blocked until the XML passes. Soft preview does not bypass that gate.',
      'Result status Needs attention / Do not publish means fix the listed problems before you share the file.',
    ],
  },
] as const;

/**
 * Return section ids present in the catalog (for fail-closed tests).
 * @example
 * const _ = true;
 */
export function listOperatorInstructionIds(): OperatorInstructionSectionId[] {
  return OPERATOR_INSTRUCTION_SECTIONS.map((section) => section.id);
}

/**
 * Look up one Help section by id.
 * @param id - Section id
 * @returns Section or undefined when missing
 * @example
 * const _ = true;
 */
export function getOperatorInstructionSection(
  id: OperatorInstructionSectionId,
): OperatorInstructionSection | undefined {
  return OPERATOR_INSTRUCTION_SECTIONS.find((section) => section.id === id);
}

/**
 * Flat operator-visible strings from Help content (catalog + guard scans).
 * @example
 * const _ = true;
 */
export function collectOperatorInstructionCopy(): {
  id: string;
  text: string;
}[] {
  const entries: { id: string; text: string }[] = [
    { id: 'help.dialog-title', text: OPERATOR_HELP_DIALOG_TITLE },
    { id: 'help.dialog-intro', text: OPERATOR_HELP_DIALOG_INTRO },
    { id: 'help.one-pager-link-label', text: OPERATOR_HELP_ONE_PAGER_LINK_LABEL },
    { id: 'help.got-it-label', text: OPERATOR_HELP_GOT_IT_LABEL },
  ];
  for (const section of OPERATOR_INSTRUCTION_SECTIONS) {
    entries.push({ id: `help.section.${section.id}.title`, text: section.title });
    section.body.forEach((line, index) => {
      entries.push({
        id: `help.section.${section.id}.body.${index}`,
        text: line,
      });
    });
  }
  return entries;
}
