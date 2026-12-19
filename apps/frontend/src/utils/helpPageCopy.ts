/**
 * Help page sections: quick path, paste tips, report type, notes, sending,
 * and the Beta label. The Convert steps tips that left Convert are folded
 * into the matching sections.
 * [Corpus: fr FR-101] [Corpus: ui-style §Help]
 */

import type { AppView } from './appRoutes';

/**
 * One piece of a help line: plain text, an in-app link, code, or bold.
 * @example
 * const _ = true;
 */
export type HelpPart =
  | string
  | { link: AppView; text: string }
  | { mono: string }
  | { bold: string };

/**
 * One Help section.
 * @example
 * const _ = true;
 */
export interface HelpSection {
  /** Stable id; also the test id suffix. */
  id: 'quick-path' | 'paste-tac' | 'product-pick' | 'notes' | 'sending' | 'beta';
  /** Small label in the head. */
  label: string;
  /** One-line answer in the head. */
  answer: string;
  /** Numbered list when true. */
  ordered: boolean;
  /** Lines of the body. */
  lines: HelpPart[][];
}

/** Help sections in page order. */
export const HELP_SECTIONS: readonly HelpSection[] = [
  {
    id: 'quick-path',
    label: 'Quick path',
    answer: 'Paste, convert, validate, then download or send.',
    ordered: true,
    lines: [
      [
        'Paste a TAC report into ',
        { link: 'converter', text: 'Convert' },
        ', or upload a file from Options.',
      ],
      ['Select Convert, then Validate IWXXM.'],
      [
        'Download the .xml, or send it from ',
        { link: 'dissemination', text: 'Dissemination' },
        '.',
      ],
    ],
  },
  {
    id: 'paste-tac',
    label: 'Paste tips',
    answer: 'A bulletin heading is fine. End each report with =.',
    ordered: false,
    lines: [
      [
        'You can paste a WMO bulletin heading above the report, for example ',
        { mono: 'SAXX31 TNCM 081200' },
        ' before a METAR. The converter removes it when it can.',
      ],
      [
        'End each report with ',
        { mono: '=' },
        ' where the format needs it. Keep the product type consistent with the heading letters.',
      ],
      [
        'Validating IWXXM needs XML that starts with ',
        { mono: '<' },
        '. If you paste TAC there, the app asks you to convert first.',
      ],
    ],
  },
  {
    id: 'product-pick',
    label: 'Choosing the report type',
    answer: 'Auto-detect works for most reports.',
    ordered: false,
    lines: [
      [
        'Auto-detect works for most reports. The detected type shows next to the report.',
      ],
      [
        'To set the type yourself, open Options. The wrong type gives the wrong IWXXM structure.',
      ],
    ],
  },
  {
    id: 'notes',
    label: 'Errors, warnings and notes',
    answer: 'Errors block conversion. Warnings and info notes do not.',
    ordered: false,
    lines: [
      [{ bold: 'Errors' }, ' block conversion. Fix them first.'],
      [{ bold: 'Warnings' }, ' are recorded but do not block.'],
      [
        { bold: 'Info notes' },
        ' confirm what was recognised. Every code links to the ',
        { link: 'catalog', text: 'Rule catalogs' },
        '.',
      ],
      [
        'Select a note to go to the part of the report it is about. When a note has no place in the report, it says so.',
      ],
    ],
  },
  {
    id: 'sending',
    label: 'Sending reports',
    answer: 'WIS2 gives you a link. EDIS sends an email.',
    ordered: false,
    lines: [
      [
        { bold: 'WIS2' },
        ' publishes to the CMO central WIS2 node and gives you a link to share.',
      ],
      [{ bold: 'EDIS' }, ' emails the bulletin as plain text to RTH Washington.'],
      [
        'The bulletin heading fills in from station defaults. You can override any part for one send.',
      ],
    ],
  },
  {
    id: 'beta',
    label: 'Beta label',
    answer: 'Still being tested. Hidden until you turn it on.',
    ordered: false,
    lines: [
      [
        { bold: 'Beta' },
        ': the feature works from start to finish but is still being tested. Do not rely on it for operational decisions.',
      ],
      [
        'Beta features are hidden by default. Turn them on in ',
        { link: 'preferences', text: 'Preferences' },
        ', under Beta features.',
      ],
      [
        'Some parts of a Beta feature may not be connected yet. The page says which, and those actions are switched off.',
      ],
      [
        'Each Beta page has a note at the top listing what works now and what does not yet.',
      ],
    ],
  },
];

/** Side panel copy. */
export const HELP_COPY = {
  title: 'Help',
  videoHeading: 'Watch: convert a report',
  videoSlot: 'Convert walkthrough video',
  transcript: 'Transcript',
  captions: 'captions on',
  stuckHeading: 'Still stuck?',
  feedback: 'Send feedback',
  glossary: 'Glossary',
} as const;

/** Transcript of the walkthrough (the narration script). */
export const HELP_TRANSCRIPT_URL = '/content/tutorial/convert-v1-audio-script.md';

/**
 * Plain text of a help line, for search and the copy guard.
 *
 * @param line - Parts of one line
 * @returns The words of the line
 * @example
 * const _ = true;
 */
export function helpLineText(line: HelpPart[]): string {
  return line
    .map((part) => {
      if (typeof part === 'string') {
        return part;
      }
      if ('link' in part) {
        return part.text;
      }
      return 'mono' in part ? part.mono : part.bold;
    })
    .join('');
}
