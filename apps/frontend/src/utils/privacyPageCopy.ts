/**
 * Privacy page copy: what is stored, where, and how to remove it.
 * [Corpus: fr FR-049 FR-102] [Corpus: ui-style §Privacy]
 */

/**
 * One panel of the page: a heading and its term and detail rows.
 * @example
 * const _ = true;
 */
export interface PrivacySection {
  id: string;
  title: string;
  rows: { term: string; detail: string }[];
}

/** Privacy page copy. */
export const PRIVACY_COPY = {
  crumbProfile: 'Profile',
  title: 'Privacy',
  sub: 'What the app stores, and how to remove it. There are no usage analytics.',
  manage: 'Export or delete your data in Profile',
} as const;

/** Page sections in order. */
export const PRIVACY_SECTIONS: PrivacySection[] = [
  {
    id: 'browser',
    title: 'In this browser',
    rows: [
      {
        term: 'Settings',
        detail: 'Your preferences, and your sign-in when you have an account.',
      },
      {
        term: 'History',
        detail:
          'Reports and drafts. They stay in this browser unless you sign in. Clear them at any time.',
      },
    ],
  },
  {
    id: 'account',
    title: 'In your account',
    rows: [
      {
        term: 'Details',
        detail: 'Your email address, and your name and organisation if you add them.',
      },
      {
        term: 'Synced data',
        detail:
          'Your History and preferences. Deleting your account removes them from the server.',
      },
    ],
  },
  {
    id: 'server',
    title: 'On the server',
    rows: [
      {
        term: 'Conversions',
        detail:
          'The report text, the IWXXM result and the time are logged, with or without an account.',
      },
    ],
  },
];
