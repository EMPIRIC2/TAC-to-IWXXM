/**
 * Privacy page and consent banner copy. Bracketed values come from
 * `data/privacyNotice.json` and are placeholders until the operator sets them.
 * [Corpus: fr FR-100] [Corpus: ui-style §Privacy]
 */

import privacyNotice from '@/data/privacyNotice.json';

/** Placeholder values from the privacy notice config. */
export const PRIVACY_NOTICE = {
  country: privacyNotice.hostingCountry.value,
  retention: privacyNotice.retentionPeriod.value,
  reAsk: privacyNotice.reAskInterval.value,
  controller: privacyNotice.dataController.value,
  contact: privacyNotice.privacyContact.value,
  noticeUrl: privacyNotice.privacyNoticeUrl.value,
  signInProviders: privacyNotice.signInProviders.value,
} as const;

/** Banner copy. */
export const CONSENT_COPY = {
  heading: 'Can we count how the app is used?',
  body: 'It helps us improve TAC to IWXXM. We never collect report text. Analytics stays off unless you say yes.',
  details: 'Privacy details',
  noThanks: 'No thanks',
  allow: 'Allow analytics',
  choose: 'Choose',
  essential: 'Essential',
  essentialOn: 'always on',
  essentialHint: 'Keeps you signed in and remembers your settings.',
  usage: 'Usage analytics',
  usageHint: 'Which pages and features are used, and how long a conversion takes.',
  errors: 'Error reports',
  errorsHint: 'A technical report when something breaks.',
  rejectAll: 'Reject all',
  save: 'Save my choice',
  change: 'Change in Privacy',
  close: 'Close',
} as const;

/**
 * One row of a "What is collected" list.
 * @example
 * const _ = true;
 */
export interface CollectedRow {
  term: string;
  detail: string;
}

/** Privacy page copy. */
export const PRIVACY_COPY = {
  crumbProfile: 'Profile',
  title: 'Privacy and analytics',
  sub: 'Analytics is off unless you turn it on. You can change your mind at any time.',
  offHead: 'Analytics is off',
  offSub: 'Only what the app needs to work is stored. Nothing is sent for analytics.',
  deletedHead: 'Your analytics data is deleted',
  bothOnHead: 'Usage analytics and error reports are on',
  usageOnHead: 'Usage analytics is on',
  errorsOnHead: 'Error reports are on',
  onSub: 'Thank you. Turn either off below at any time.',
  turnAllOff: 'Turn all off',
  usageTitle: 'Usage analytics',
  usageBody: 'Counts which pages and features are used, so we know what to improve.',
  errorsTitle: 'Error reports',
  errorsBody: 'Sends a technical report when something breaks, so we can fix it.',
  essentialTitle: 'Essential',
  essentialBody:
    'Keeps you signed in and remembers your settings. No consent is needed for this.',
  alwaysOn: 'Always on',
  whatCollected: 'What is collected',
  on: 'On',
  off: 'Off',
  recordHeading: 'Your choice on record',
  rightsHeading: 'Your rights',
  rightCopy: 'Get a copy of the data held about you',
  rightDelete: 'Delete analytics already collected',
  rightAsk: 'Ask a question or object',
  request: 'Request',
  delete: 'Delete',
  email: 'Email',
  fullNotice: 'Read the full privacy notice',
  deleteTitle: 'Delete your analytics data?',
  deleteBody:
    'This removes usage analytics and error reports already collected from you, and turns both off. Your reports and History are not affected. It cannot be undone.',
  cancel: 'Cancel',
  confirmDelete: 'Delete my data',
  notReached:
    'The privacy service could not be reached. Your choice is kept in this browser and nothing is sent.',
  exportFailed: 'The copy could not be made. Try again in a moment.',
  deleteFailed: 'Nothing was deleted. Try again in a moment.',
} as const;

/** What usage analytics collects. */
export const USAGE_COLLECTED: CollectedRow[] = [
  {
    term: 'Collected',
    detail:
      'Buttons pressed and pages opened, with the time, the report type converted, how long it took, and your screen size and browser.',
  },
  {
    term: 'Never collected',
    detail: 'Report text, station identifiers tied to you, your name or email.',
  },
  {
    term: 'Stored in',
    detail: `Our own database, hosted in ${PRIVACY_NOTICE.country}. Not shared with any analytics company.`,
  },
  { term: 'Kept for', detail: `${PRIVACY_NOTICE.retention}, then deleted.` },
  {
    term: 'Legal basis',
    detail: 'Your consent. You can withdraw it here at any time.',
  },
];

/** What error reports collect. */
export const ERRORS_COLLECTED: CollectedRow[] = [
  {
    term: 'Collected',
    detail:
      'The error, the page it happened on, and your browser version. Email addresses and web address details are removed first.',
  },
  {
    term: 'Never included',
    detail:
      'Report text. Anything that looks like a report is removed before the report is sent.',
  },
  {
    term: 'Stored in',
    detail: `Our own database, hosted in ${PRIVACY_NOTICE.country}. Not shared with any other company.`,
  },
  { term: 'Kept for', detail: `${PRIVACY_NOTICE.retention}, then deleted.` },
  {
    term: 'Legal basis',
    detail: 'Your consent. You can withdraw it here at any time.',
  },
];

/** What essential storage holds. */
export const ESSENTIAL_COLLECTED: CollectedRow[] = [
  {
    term: 'Collected',
    detail: 'Sign-in session, your preferences, and your consent choice.',
  },
  {
    term: 'Stored',
    detail:
      'In this browser. Reports in History stay in this browser unless you sign in.',
  },
  { term: 'Shared with', detail: 'No one.' },
];

/**
 * Head and line of the verdict panel.
 *
 * @param analytics - Usage analytics on
 * @param errors - Error reports on
 * @param deleted - Counts after a delete, or null
 * @returns Head, line, and whether either is on
 * @example
 * const _ = true;
 */
export function privacyVerdict(
  analytics: boolean,
  errors: boolean,
  deleted: { events: number; reports: number } | null,
): { head: string; sub: string; anyOn: boolean } {
  if (analytics || errors) {
    const head =
      analytics && errors
        ? PRIVACY_COPY.bothOnHead
        : analytics
          ? PRIVACY_COPY.usageOnHead
          : PRIVACY_COPY.errorsOnHead;
    return { head, sub: PRIVACY_COPY.onSub, anyOn: true };
  }
  if (deleted) {
    return {
      head: PRIVACY_COPY.deletedHead,
      sub: `Both are now off. ${deleted.events} usage ${deleted.events === 1 ? 'event' : 'events'} and ${deleted.reports} error ${deleted.reports === 1 ? 'report were' : 'reports were'} deleted.`,
      anyOn: false,
    };
  }
  return { head: PRIVACY_COPY.offHead, sub: PRIVACY_COPY.offSub, anyOn: false };
}

/**
 * Sentence for "Your choice on record".
 *
 * @param record - Stored choice, or null
 * @returns Sentence
 * @example
 * const _ = true;
 */
export function recordLine(
  record: { analytics: boolean; errorReports: boolean } | null,
): string {
  if (!record) {
    return 'You have not chosen yet, so nothing is sent.';
  }
  if (record.analytics && record.errorReports) {
    return 'You allowed usage analytics and error reports.';
  }
  if (record.analytics) {
    return 'You allowed usage analytics only.';
  }
  return record.errorReports
    ? 'You allowed error reports only.'
    : 'You said no to analytics.';
}
