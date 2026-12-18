/**
 * Profile page copy and the one-line summaries of each linked setting.
 * [Corpus: fr FR-098] [Corpus: ui-style §Profile]
 */

import type { AppPreferences } from './appPreferences';
import { REPORT_TYPE_OPTIONS } from './appPreferences';
import { consentResultText, type ConsentRecord } from './consent';
import {
  COLOUR_VISION_OPTIONS,
  TEXT_SIZE_OPTIONS,
  type DisplayPreferences,
} from './displayPreferences';

/** Profile page copy. */
export const PROFILE_COPY = {
  title: 'Profile',
  sub: 'Your account and every setting, in one place.',
  signOut: 'Sign out',
  outHead: 'You are not signed in',
  outSub: 'Settings below are saved on this device only.',
  createAccount: 'Create an account',
  signIn: 'Sign in',
  detailsLabel: 'Your details',
  detailsAnswer: 'Name, email and organisation.',
  name: 'Name',
  email: 'Email',
  organisation: 'Organisation',
  saveDetails: 'Save details',
  detailsHint: 'Your name appears in the sent log when you send a bulletin.',
  securityLabel: 'Sign-in and security',
  securityAnswer: 'Password set · the device list is not available yet.',
  password: 'Password',
  changePassword: 'Change password',
  newPassword: 'New password',
  confirmPassword: 'Type the new password again',
  savePassword: 'Save password',
  cancel: 'Cancel',
  thisDevice: 'This device',
  current: 'Current',
  otherDevices: 'Other devices',
  otherDevicesHint: 'The list of other devices is not available yet.',
  everyDevice: 'Sign out on every device',
  signOutEverywhere: 'Sign out everywhere',
  preferencesLabel: 'Preferences',
  betaLabel: 'Beta features',
  wis2Label: 'WIS2 setup',
  wis2In: 'Not connected yet.',
  wis2Out: 'Sign in to set up publishing to WIS2.',
  beta: 'Beta',
  privacyLabel: 'Privacy and analytics',
  dataLabel: 'Your data',
  dataAnswer: 'Export, clear this browser, or delete your account.',
  exportRow: 'Download your history and settings',
  export: 'Export',
  clearRow: 'Clear what is stored in this browser',
  clear: 'Clear local data',
  deleteRow: 'Delete your account',
  deleteHint: 'Removes your account and synced history. It cannot be undone.',
  deleteSignedOut:
    'Sign in to delete your account. Without one, there is nothing to delete.',
  deleteAccount: 'Delete account',
  deleteTitle: 'Delete your account?',
  deleteBody:
    'This removes your account and the history synced to it. Reports kept only in this browser stay here. It cannot be undone.',
  clearTitle: 'Clear what is stored in this browser?',
  clearBody:
    'This removes history, drafts, preferences and your analytics choice from this browser, and turns analytics off. Your sign-in stays as it is. It cannot be undone.',
  setupHeading: 'Setup',
  setupSignedIn: 'Signed in',
  setupDetails: 'Your details',
  setupAnalytics: 'Analytics choice made',
  setupWis2: 'WIS2 connected',
  done: 'Done',
  todo: 'To do',
  setupNoteIn: 'WIS2 is only needed if you send bulletins.',
  setupNoteOut: 'Sign in to sync settings and to send bulletins.',
  loadFailed: 'Your account details could not be loaded. Try again in a moment.',
} as const;

/** Beta pages, in the order the summary names them. */
const BETA_PAGES = 'Live map, Live feed, Station health and Dissemination';

/**
 * Preferences summary, such as "Standard colours and text · UTC · auto-detect report type."
 *
 * @param display - Display preferences
 * @param app - Time and converting preferences
 * @returns One line
 * @example
 * const _ = true;
 */
export function preferencesSummary(
  display: DisplayPreferences,
  app: AppPreferences,
): string {
  const cv = COLOUR_VISION_OPTIONS.find((option) => option.id === display.colourVision);
  const size = TEXT_SIZE_OPTIONS.find((option) => option.id === display.textSize);
  const look =
    display.textSize === 'standard'
      ? `${cv?.label} colours and text`
      : `${cv?.label} colours, ${size?.label.toLowerCase()} text`;
  const time = app.showLocalTime ? 'UTC with local time' : 'UTC';
  const type =
    app.defaultReportType === 'auto'
      ? 'auto-detect report type'
      : `${REPORT_TYPE_OPTIONS.find((option) => option.id === app.defaultReportType)?.label} by default`;
  return `${look} · ${time} · ${type}.`;
}

/**
 * Beta summary.
 *
 * @param on - Show Beta features
 * @returns One line
 * @example
 * const _ = true;
 */
export function betaSummary(on: boolean): string {
  return on ? `On. ${BETA_PAGES} are in the menu.` : `Off. ${BETA_PAGES} are hidden.`;
}

/**
 * Privacy summary.
 *
 * @param record - Consent choice, or null
 * @returns One line
 * @example
 * const _ = true;
 */
export function privacySummary(record: ConsentRecord | null): string {
  return consentResultText(record?.analytics === true, record?.errorReports === true);
}

/**
 * One setup checklist line.
 * @example
 * const _ = true;
 */
export interface SetupItem {
  text: string;
  done: boolean;
}

/**
 * Setup checklist.
 *
 * @param signedIn - Signed in
 * @param hasName - Name is set
 * @param hasConsent - A consent choice is stored
 * @returns Four lines
 * @example
 * const _ = true;
 */
export function setupItems(
  signedIn: boolean,
  hasName: boolean,
  hasConsent: boolean,
): SetupItem[] {
  return [
    { text: PROFILE_COPY.setupSignedIn, done: signedIn },
    { text: PROFILE_COPY.setupDetails, done: signedIn && hasName },
    { text: PROFILE_COPY.setupAnalytics, done: hasConsent },
    { text: PROFILE_COPY.setupWis2, done: false },
  ];
}
