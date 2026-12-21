/**
 * Operator-visible copy of the WIS2 setup page (`/wis2-setup`). Words come
 * from the design. The sign-in step says that no WIS2 sign-in details are
 * collected until a connection to the CMO node exists, and no line says that
 * a WIS2 publish meets the ICAO exchange requirement.
 * [Corpus: ui-style] [Corpus: fr FR-097] [Corpus: dissemination-posture]
 */

import type { OperatorVisibleCopyEntry } from '@/models/operatorCopy';

/**
 * Every string of the page, by short key.
 * @example
 * const _ = true;
 */
export const WIS2_TEXT = {
  crumbProfile: 'Profile',
  title: 'WIS2 setup',
  sub: 'What this app needs to publish your reports to WIS2 through the CMO central node.',
  supplementary:
    'WIS2 is a supplementary channel. It does not replace sending IWXXM over AMHS.',
  verdictHead: 'Not connected yet. {done} of 3 steps done',
  verdictNext1: 'Next: add your centre details.',
  verdictNext2: 'Next: connect to the CMO node when the connection is ready.',
  verdictGo: 'Go to step {n}',
  stateDone: 'Done',
  stateTodo: 'To do',
  stateOptional: 'Optional',
  step1Kicker: 'Step 1 · Your centre',
  step1Todo: 'Add your centre name, country and centre-id.',
  step1Line: '{country} · centre-id {id}',
  centreName: 'Centre name',
  country: 'Country',
  centreId: 'Centre-id',
  centreIdTip:
    'The name that identifies your centre on WIS2. WMO assigns it when the centre registers.',
  centreIdHint: 'Lower case, with hyphens. It appears in every topic.',
  contactEmail: 'Contact email',
  contactEmailHint: 'Shown to WMO and CMO for problems with your data.',
  step2Kicker: 'Step 2 · Connection to the CMO node',
  step2Line: 'Not connected yet. The connection to the CMO node is not ready.',
  nodeAddress: 'Node address',
  nodeAddressValue: '[cmo-wis2-node]',
  nodeAddressHint: 'Fixed. Every member publishes through the CMO node.',
  notConnectedTag: 'Not connected yet',
  credentialsNote:
    'Sign-in details are not collected yet. This app will ask for the username and access token from CMO when the connection to the CMO node is ready, and will keep them on the server, never in this browser.',
  testConnection: 'Test connection',
  notTested: 'Not tested yet',
  step3Kicker: 'Step 3 · What to publish',
  step3Todo: 'Choose the reports to publish.',
  reports: 'Reports to publish',
  productMetarSpeci: 'METAR and SPECI',
  productTaf: 'TAF',
  productSigmet: 'SIGMET',
  format: 'Format',
  formatIwxxmTac: 'IWXXM and TAC',
  formatIwxxm: 'IWXXM',
  formatTac: 'TAC',
  stations: 'Stations',
  stationsAll: 'All my stations',
  stationsChoose: 'Choose stations…',
  stationsAllLine: 'all my stations',
  stationsOne: '1 station',
  stationsMany: '{n} stations',
  stationList: 'Station ICAO codes',
  stationListHint: 'Separate the codes with spaces or commas. Up to 50 stations.',
  topics: 'Topics',
  topicsTip:
    'The WIS2 channels your reports are published under. Other centres subscribe to them.',
  topicsLabel: ' your reports will use',
  topicsHint: 'Built from your centre-id.',
  topicsConfirm: '[Confirm the topic names with CMO]',
  topicsEmpty: 'Add your centre-id in step 1 and save to see the topics.',
  topicMissing:
    '{product} has no WIS2 aviation topic yet, so it is not published to WIS2.',
  step4Kicker: 'Optional · Catalogue description',
  step4Line: 'Describe your data for the WIS2 catalogue.',
  catalogueIntro:
    'A short description of your data, so other centres can find it in the WIS2 catalogue.',
  catalogueTitle: 'Title',
  dataPolicy: 'Data policy',
  policyRecommended: 'Recommended',
  policyCore: 'Core (free and unrestricted)',
  coreWarning: 'Aviation data on WIS2 should be recommended, not core.',
  description: 'Description',
  catalogueConfirm:
    '[Confirm: does CMO publish this record for members, or does each member?]',
  sideHead: 'WIS2 on the WMO website',
  sideIntro: 'Check your data, the catalogue and the official guidance at the source.',
  openWebsite: 'Open the WIS2 website',
  link1: 'WMO Information System (WIS2)',
  link1Sub: 'What WIS2 is and how it is rolling out. · wmo.int',
  link2: 'WIS2 community pages',
  link2Sub: 'Guides, topic names and node registration. · community.wmo.int',
  link3: 'wis2box documentation',
  link3Sub: 'The WMO reference software for a WIS2 node. · docs.wis2box.wis.wmo.int',
  linksNote: 'Links open in a new tab. You stay signed in here.',
  leaveTitle: 'Open the WIS2 website?',
  leaveBefore: 'You are going to ',
  leaveHost: 'wmo.int',
  leaveAfter:
    ', run by the World Meteorological Organization. It opens in a new tab and this page stays open.',
  stay: 'Stay here',
  continue: 'Continue to wmo.int',
  save: 'Save',
  saving: 'Saving…',
  lastSaved: 'Last saved {time} UTC',
  saved: 'Saved. Last saved {time} UTC',
  notSaved: 'Not saved yet',
  publishBefore: 'Nothing is published until you send a report from ',
  publishLink: 'Dissemination',
  publishAfter: '.',
  lockedHead: 'Sign in to set up WIS2',
  lockedSub: 'The WIS2 setup is kept with your account, so it needs sign-in.',
  signIn: 'Sign in',
  register: 'Create an account',
  needsSignIn: 'Needs sign-in',
  lockedStep1: 'Your centre',
  lockedStep2: 'Connection to the CMO node',
  lockedStep3: 'What to publish',
  tooLong: 'Use {max} characters or fewer.',
  badCentreId: 'Use lower case letters, numbers and hyphens only, with no space.',
  badEmail: 'Enter an email address such as name@example.org.',
  stationsEmpty: 'Enter at least one ICAO code.',
  stationsBad: 'Not an ICAO code: {codes}.',
  stationsTooMany: 'Choose 50 stations or fewer.',
  error401: 'Your session has ended. Sign in again, then try again.',
  error413: 'The setup is too large to save. Make the description shorter.',
  error422: 'The service did not accept these details: {detail}',
  errorSave: 'Could not save. Check your connection and try again.',
} as const;

/**
 * Key of one string in {@link WIS2_TEXT}.
 * @example
 * const _ = true;
 */
export type Wis2TextKey = keyof typeof WIS2_TEXT;

/**
 * Fill `{name}` slots in a copy string.
 *
 * @param text - Copy with slots
 * @param values - Slot values
 * @returns Filled text
 * @example
 * const _ = true;
 */
export function wis2Fill(
  text: string,
  values: Record<string, string | number>,
): string {
  return text.replace(/\{(\w+)\}/g, (slot, name: string) =>
    name in values ? String(values[name]) : slot,
  );
}

/**
 * Catalog entries for the operator copy guard.
 * @example
 * const _ = true;
 */
export const WIS2_SETUP_COPY: OperatorVisibleCopyEntry[] = Object.entries(
  WIS2_TEXT,
).map(([id, text]) => ({ id: `wis2.${id}`, text }));
