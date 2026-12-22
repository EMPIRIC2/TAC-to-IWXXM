/**
 * Form rules and labels of the Dissemination page: station defaults,
 * contacts, counts, dates and API error messages. The rules match the
 * API's checks so the operator sees the error before saving.
 * [Corpus: api] [Corpus: fr FR-090..FR-097]
 */

import { BetaApiError } from './betaApi';
import { BETA_LOAD_FAILED } from './betaPagesCopy';
import type {
  Contact,
  ContactChannel,
  ContactInput,
  StationDefault,
  StationDefaultInput,
} from './disseminationApi';
import { DC, DCH } from './disseminationPageCopy';

/** Products a contact can take. */
export const CONTACT_PRODUCTS = [
  'METAR',
  'SPECI',
  'TAF',
  'SIGMET',
  'AIRMET',
  'ALL',
] as const;

/** Contact channels in display order. */
export const CONTACT_CHANNELS: readonly ContactChannel[] = [
  'edis',
  'wis2',
  'email',
  'amhs',
];

const EMAIL_RE =
  /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;
const ASCII_RE = /^[\x20-\x7E]+$/;

/**
 * Station default form.
 * @example
 * const _ = true;
 */
export interface StationForm {
  /** METAR T1T2A1A2ii. */
  metar: string;
  /** TAF T1T2A1A2ii. */
  taf: string;
  /** Originator. */
  cccc: string;
}

/**
 * Error text by form field.
 * @example
 * const _ = true;
 */
export type FormErrors<K extends string> = Partial<Record<K, string>>;

/**
 * Form values from a saved row.
 *
 * @param row - Saved row, or undefined
 * @returns Form
 * @example
 * const _ = true;
 */
export function stationForm(row: StationDefault | undefined): StationForm {
  return {
    metar: row?.metar_ttaaii ?? '',
    taf: row?.taf_ttaaii ?? '',
    cccc: row?.cccc ?? '',
  };
}

/**
 * Check the station default form.
 *
 * @param form - Form
 * @returns Errors
 * @example
 * const _ = true;
 */
export function validateStationDefault(
  form: StationForm,
): FormErrors<keyof StationForm> {
  const errors: FormErrors<keyof StationForm> = {};
  const metar = form.metar.trim().toUpperCase();
  const taf = form.taf.trim().toUpperCase();
  const cccc = form.cccc.trim().toUpperCase();
  if (metar && !/^SA[A-Z]{2}\d{2}$/.test(metar)) {
    errors.metar = DC.errMetar;
  }
  if (taf && !/^F[TC][A-Z]{2}\d{2}$/.test(taf)) {
    errors.taf = DC.errTaf;
  }
  if (cccc && !/^[A-Z]{4}$/.test(cccc)) {
    errors.cccc = DC.errCccc;
  }
  return errors;
}

/**
 * API body from the station default form.
 *
 * @param form - Form
 * @returns Body
 * @example
 * const _ = true;
 */
export function stationInput(form: StationForm): StationDefaultInput {
  const clean = (value: string) => value.trim().toUpperCase() || null;
  return {
    metar_ttaaii: clean(form.metar),
    taf_ttaaii: clean(form.taf),
    cccc: clean(form.cccc),
  };
}

/**
 * Check a contact address for its channel.
 *
 * @param channel - Channel
 * @param address - Trimmed address
 * @returns Error text, or undefined
 * @example
 * const _ = true;
 */
function addressError(channel: ContactChannel, address: string): string | undefined {
  if (!address) {
    return DC.errAddress;
  }
  if (channel === 'email' || channel === 'edis') {
    return EMAIL_RE.test(address) ? undefined : DC.errEmail;
  }
  if (channel === 'wis2') {
    return /^https:\/\/[^\s/]+/.test(address) ? undefined : DC.errHttps;
  }
  return ASCII_RE.test(address) ? undefined : DC.errAmhs;
}

/**
 * Check the contact form.
 *
 * @param form - Contact
 * @returns Errors
 * @example
 * const _ = true;
 */
export function validateContact(
  form: ContactInput,
): FormErrors<'name' | 'address' | 'products'> {
  const errors: FormErrors<'name' | 'address' | 'products'> = {};
  if (!form.name.trim()) {
    errors.name = DC.errName;
  }
  const address = addressError(form.channel, form.address.trim());
  if (address) {
    errors.address = address;
  }
  if (form.products.length === 0) {
    errors.products = DC.errProducts;
  }
  return errors;
}

/**
 * Tick or untick a product; ALL stands alone.
 *
 * @param products - Current products
 * @param product - Product to toggle
 * @returns New list
 * @example
 * const _ = true;
 */
export function toggleProduct(products: readonly string[], product: string): string[] {
  if (products.includes(product)) {
    return products.filter((item) => item !== product);
  }
  if (product === 'ALL') {
    return ['ALL'];
  }
  return [...products.filter((item) => item !== 'ALL'), product];
}

/**
 * Products as text.
 *
 * @param products - Products
 * @returns `All`, or names joined by commas
 * @example
 * const _ = true;
 */
export function productsLabel(products: readonly string[]): string {
  return products.includes('ALL') ? DC.all : products.join(', ');
}

/**
 * Number with a singular or plural noun.
 *
 * @param count - Number
 * @param one - Singular noun
 * @param many - Plural noun
 * @returns Text such as `3 contacts`
 * @example
 * const _ = true;
 */
export function countLabel(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/**
 * Summary of the address book, such as `3 contacts: 1 EDIS, 1 WIS2, 1 email.`
 *
 * @param contacts - Contacts
 * @returns Summary
 * @example
 * const _ = true;
 */
export function contactsSummary(contacts: readonly Contact[]): string {
  if (contacts.length === 0) {
    return DC.noContacts;
  }
  const parts = CONTACT_CHANNELS.map((channel) => {
    const count = contacts.filter((contact) => contact.channel === channel).length;
    const name = channel === 'email' ? DCH.email.toLowerCase() : DCH[channel];
    return count > 0 ? `${count} ${name}` : '';
  }).filter(Boolean);
  return `${countLabel(contacts.length, DC.contactOne, DC.contacts)}: ${parts.join(', ')}.`;
}

/**
 * Date part of an ISO time.
 *
 * @param iso - ISO time
 * @returns `YYYY-MM-DD`, or empty
 * @example
 * const _ = true;
 */
export function shortDate(iso: string | null | undefined): string {
  return iso ? iso.slice(0, 10) : '';
}

/**
 * UTC hour and minute of an ISO time.
 *
 * @param iso - ISO time
 * @returns `HH:MM`
 * @example
 * const _ = true;
 */
export function utcTime(iso: string): string {
  return new Date(iso).toISOString().slice(11, 16);
}

/**
 * Message for a failed call, and whether the operator must sign in again.
 * @example
 * const _ = true;
 */
export interface ErrorView {
  /** Message. */
  message: string;
  /** True for 401. */
  signIn: boolean;
}

/**
 * Message for a failed API call: 401 asks to sign in again, other 4xx show
 * the API's detail, and anything else shows the generic message.
 *
 * @param error - Caught value
 * @returns Message and sign-in flag
 * @example
 * const _ = true;
 */
export function describeError(error: unknown): ErrorView {
  if (!(error instanceof BetaApiError)) {
    return { message: BETA_LOAD_FAILED, signIn: false };
  }
  if (error.status === 401) {
    return { message: DC.sessionExpired, signIn: true };
  }
  if (error.status >= 400 && error.status < 500) {
    // Pydantic puts "Value error, " before a validator's own sentence.
    return { message: error.message.replace(/^Value error, /, ''), signIn: false };
  }
  return { message: BETA_LOAD_FAILED, signIn: false };
}
