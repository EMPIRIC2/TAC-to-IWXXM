/**
 * Form logic of the WIS2 setup page: the draft the operator edits, the
 * check before a save, and the PATCH body. No WIS2 sign-in field exists.
 * Lengths follow the `wis2_setups` table.
 * [Corpus: fr FR-097] [Corpus: api] [Corpus: dissemination-posture]
 */

import { WIS2_TEXT, wis2Fill } from './wis2SetupCopy';
import type {
  Wis2DataPolicy,
  Wis2Format,
  Wis2Product,
  Wis2Setup,
  Wis2SetupEdit,
} from './wis2SetupApi';

/**
 * Most stations in a chosen list.
 * @example
 * const _ = true;
 */
export const WIS2_MAX_STATIONS = 50;

/**
 * Largest length of each text field.
 * @example
 * const _ = true;
 */
export const WIS2_MAX_LENGTH = {
  centreName: 120,
  country: 80,
  centreId: 64,
  contactEmail: 320,
  catalogueTitle: 160,
  catalogueDescription: 2000,
} as const;

/**
 * Text field of the form.
 * @example
 * const _ = true;
 */
export type Wis2TextField = keyof typeof WIS2_MAX_LENGTH;

/**
 * Field that can hold an error.
 * @example
 * const _ = true;
 */
export type Wis2Field = Wis2TextField | 'stationList';

/**
 * Accordion step id.
 * @example
 * const _ = true;
 */
export type Wis2StepId = 's1' | 's2' | 's3' | 's4';

/**
 * What the operator edits.
 * @example
 * const _ = true;
 */
export interface Wis2Draft {
  /** Centre name. */
  centreName: string;
  /** Country. */
  country: string;
  /** Centre-id. */
  centreId: string;
  /** Contact email. */
  contactEmail: string;
  /** Products to publish. */
  products: Wis2Product[];
  /** Report form. */
  format: Wis2Format;
  /** All stations or a chosen list. */
  stationsMode: 'all' | 'choose';
  /** Chosen ICAO codes as typed. */
  stationList: string;
  /** Catalogue title. */
  catalogueTitle: string;
  /** Data policy. */
  dataPolicy: Wis2DataPolicy;
  /** Catalogue description. */
  catalogueDescription: string;
}

/**
 * Errors by field.
 * @example
 * const _ = true;
 */
export type Wis2Errors = Partial<Record<Wis2Field, string>>;

/**
 * Fields in the order they show on the page.
 * @example
 * const _ = true;
 */
export const WIS2_FIELD_ORDER: readonly Wis2Field[] = [
  'centreName',
  'country',
  'centreId',
  'contactEmail',
  'stationList',
  'catalogueTitle',
  'catalogueDescription',
];

/**
 * Step that holds each field.
 * @example
 * const _ = true;
 */
export const WIS2_FIELD_STEP: Record<Wis2Field, Wis2StepId> = {
  centreName: 's1',
  country: 's1',
  centreId: 's1',
  contactEmail: 's1',
  stationList: 's3',
  catalogueTitle: 's4',
  catalogueDescription: 's4',
};

/**
 * Element id of each field.
 * @example
 * const _ = true;
 */
export const WIS2_FIELD_ID: Record<Wis2Field, string> = {
  centreName: 'wis2-centre-name',
  country: 'wis2-country',
  centreId: 'wis2-centre-id',
  contactEmail: 'wis2-contact-email',
  stationList: 'wis2-station-list',
  catalogueTitle: 'wis2-catalogue-title',
  catalogueDescription: 'wis2-catalogue-description',
};

/**
 * Product order on the page.
 * @example
 * const _ = true;
 */
export const WIS2_PRODUCTS: readonly Wis2Product[] = ['metar_speci', 'taf', 'sigmet'];

const CENTRE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ICAO = /^[A-Z][A-Z0-9]{3}$/;

/**
 * Build the draft from the saved setup.
 *
 * @param setup - Saved setup
 * @returns Draft
 * @example
 * const _ = true;
 */
export function draftFromSetup(setup: Wis2Setup): Wis2Draft {
  const stations = setup.publish.stations;
  return {
    centreName: setup.centre_name,
    country: setup.country,
    centreId: setup.centre_id,
    contactEmail: setup.contact_email,
    products: WIS2_PRODUCTS.filter((product) =>
      setup.publish.products.includes(product),
    ),
    format: setup.publish.format,
    stationsMode: stations === 'all' ? 'all' : 'choose',
    stationList: stations === 'all' ? '' : stations.join(' '),
    catalogueTitle: setup.catalogue.title,
    dataPolicy: setup.catalogue.data_policy,
    catalogueDescription: setup.catalogue.description,
  };
}

/**
 * Split a typed station list into upper-case codes without repeats.
 *
 * @param text - Codes separated by spaces or commas
 * @returns Codes
 * @example
 * const _ = true;
 */
export function parseStationList(text: string): string[] {
  const codes = text
    .split(/[\s,;]+/)
    .map((code) => code.toUpperCase())
    .filter(Boolean);
  return [...new Set(codes)];
}

/**
 * Check the chosen station list.
 *
 * @param text - Typed list
 * @returns Error text, or undefined
 * @example
 * const _ = true;
 */
export function stationListError(text: string): string | undefined {
  const codes = parseStationList(text);
  if (codes.length === 0) {
    return WIS2_TEXT.stationsEmpty;
  }
  const bad = codes.filter((code) => !ICAO.test(code));
  if (bad.length > 0) {
    return wis2Fill(WIS2_TEXT.stationsBad, { codes: bad.join(', ') });
  }
  return codes.length > WIS2_MAX_STATIONS ? WIS2_TEXT.stationsTooMany : undefined;
}

/**
 * Check one text field: its length, then its form.
 *
 * @param field - Field
 * @param raw - Value as typed
 * @returns Error text, or undefined
 * @example
 * const _ = true;
 */
export function textFieldError(field: Wis2TextField, raw: string): string | undefined {
  const value = raw.trim();
  const max = WIS2_MAX_LENGTH[field];
  if (value.length > max) {
    return wis2Fill(WIS2_TEXT.tooLong, { max });
  }
  if (!value) {
    return undefined;
  }
  if (field === 'centreId' && !CENTRE_ID.test(value)) {
    return WIS2_TEXT.badCentreId;
  }
  if (field === 'contactEmail' && !EMAIL.test(value)) {
    return WIS2_TEXT.badEmail;
  }
  return undefined;
}

/**
 * Check the whole draft. Empty fields are allowed: the step stays To do.
 *
 * @param draft - Draft
 * @returns Errors by field
 * @example
 * const _ = true;
 */
export function validateDraft(draft: Wis2Draft): Wis2Errors {
  const errors: Wis2Errors = {};
  for (const field of Object.keys(WIS2_MAX_LENGTH) as Wis2TextField[]) {
    const error = textFieldError(field, draft[field]);
    if (error) {
      errors[field] = error;
    }
  }
  if (draft.stationsMode === 'choose') {
    const error = stationListError(draft.stationList);
    if (error) {
      errors.stationList = error;
    }
  }
  return errors;
}

/**
 * First field with an error, in page order.
 *
 * @param errors - Errors by field
 * @returns Field, or undefined
 * @example
 * const _ = true;
 */
export function firstErrorField(errors: Wis2Errors): Wis2Field | undefined {
  return WIS2_FIELD_ORDER.find((field) => errors[field] !== undefined);
}

/**
 * Build the PATCH body: only the editable fields, trimmed.
 *
 * @param draft - Checked draft
 * @returns Body
 * @example
 * const _ = true;
 */
export function draftToEdit(draft: Wis2Draft): Wis2SetupEdit {
  return {
    centre_name: draft.centreName.trim(),
    country: draft.country.trim(),
    centre_id: draft.centreId.trim(),
    contact_email: draft.contactEmail.trim(),
    publish: {
      products: [...draft.products],
      format: draft.format,
      stations:
        draft.stationsMode === 'all' ? 'all' : parseStationList(draft.stationList),
    },
    catalogue: {
      title: draft.catalogueTitle.trim(),
      data_policy: draft.dataPolicy,
      description: draft.catalogueDescription.trim(),
    },
  };
}

/**
 * Whether the draft differs from the saved setup.
 *
 * @param draft - Draft
 * @param saved - Draft built from the saved setup
 * @returns True when there is something to save
 * @example
 * const _ = true;
 */
export function isDraftChanged(draft: Wis2Draft, saved: Wis2Draft): boolean {
  return JSON.stringify(draft) !== JSON.stringify(saved);
}

/**
 * Add or remove one product, keeping the page order.
 *
 * @param products - Chosen products
 * @param product - Product to change
 * @param on - Whether it is ticked
 * @returns New list
 * @example
 * const _ = true;
 */
export function toggleProduct(
  products: readonly Wis2Product[],
  product: Wis2Product,
  on: boolean,
): Wis2Product[] {
  return WIS2_PRODUCTS.filter((item) =>
    item === product ? on : products.includes(item),
  );
}
