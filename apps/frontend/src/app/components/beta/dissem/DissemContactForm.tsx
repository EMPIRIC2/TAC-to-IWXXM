/**
 * Inline form to add or change an address book contact: name, channel,
 * address and products, with the same checks as the API.
 * [Corpus: ui-style] [Corpus: api]
 */

import { useRef, useState } from 'react';

import {
  createContact,
  updateContact,
  type Contact,
  type ContactChannel,
  type ContactInput,
} from '@/utils/disseminationApi';
import {
  CONTACT_CHANNELS,
  CONTACT_PRODUCTS,
  describeError,
  toggleProduct,
  validateContact,
  type FormErrors,
} from '@/utils/disseminationForms';
import { DC, DCH } from '@/utils/disseminationPageCopy';
import { Button } from '../../ui/button';
import { MessageLine } from './DissemParts';

/**
 * Props for {@link DissemContactForm}.
 * @example
 * const _ = true;
 */
export interface DissemContactFormProps {
  /** Bearer token. */
  token: string;
  /** Contact id when editing, else null. */
  id: string | null;
  /** First values. */
  initial: ContactInput;
  /** The contact was saved. */
  onSaved: (contact: Contact) => void;
  /** Close the form. */
  onCancel: () => void;
}

/**
 * Props for {@link FieldError}.
 * @example
 * const _ = true;
 */
interface FieldErrorProps {
  /** Field id. */
  id: string;
  /** Error text. */
  text: string | undefined;
}

/**
 * Error under a field.
 *
 * @param props.id - Field id
 * @param props.text - Error text
 * @example
 * const _ = true;
 */
function FieldError({ id, text }: FieldErrorProps) {
  return text ? (
    <span id={`${id}-err`} className="bp-err" data-testid={`${id}-err`}>
      {text}
    </span>
  ) : null;
}

/**
 * Contact form.
 *
 * @param props - See {@link DissemContactFormProps}
 * @example
 * const _ = true;
 */
export function DissemContactForm({
  token,
  id,
  initial,
  onSaved,
  onCancel,
}: DissemContactFormProps) {
  const [form, setForm] = useState<ContactInput>(initial);
  const [errors, setErrors] = useState<FormErrors<'name' | 'address' | 'products'>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // Set at once (state updates wait for the next render), so clicks in the
  // same tick send one request.
  const inFlight = useRef(false);

  const save = async () => {
    if (inFlight.current) {
      return;
    }
    const found = validateContact(form);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      return;
    }
    inFlight.current = true;
    setSaving(true);
    setServerError(null);
    const body = { ...form, name: form.name.trim(), address: form.address.trim() };
    try {
      onSaved(
        id ? await updateContact(token, id, body) : await createContact(token, body),
      );
    } catch (error) {
      setServerError(describeError(error).message);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  return (
    <form
      className="bp-stack"
      style={{
        gap: 'calc(12 * var(--px))',
        padding: 'calc(12 * var(--px)) calc(16 * var(--px))',
        borderTop: '1px solid var(--rule)',
        background: 'var(--background)',
      }}
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
      noValidate
      data-testid="dissem-contact-form"
    >
      <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 600 }}>
        {id ? DC.editContact : DC.addContact}
      </h3>
      <div className="bp-grid bp-grid--220">
        <div>
          <label className="bp-lbl" htmlFor="dissem-c-name">
            {DC.name}
          </label>
          <input
            id="dissem-c-name"
            className="bp-in"
            value={form.name}
            maxLength={80}
            autoFocus
            aria-invalid={errors.name ? true : undefined}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            data-testid="dissem-c-name"
          />
          <FieldError id="dissem-c-name" text={errors.name} />
        </div>
        <div>
          <label className="bp-lbl" htmlFor="dissem-c-channel">
            {DC.channel}
          </label>
          <select
            id="dissem-c-channel"
            className="bp-in"
            value={form.channel}
            onChange={(e) =>
              setForm({ ...form, channel: e.target.value as ContactChannel })
            }
            data-testid="dissem-c-channel"
          >
            {CONTACT_CHANNELS.map((channel) => (
              <option key={channel} value={channel}>
                {DCH[channel]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="bp-lbl" htmlFor="dissem-c-address">
            {DC.address}
          </label>
          <input
            id="dissem-c-address"
            className="bp-in bp-mono"
            value={form.address}
            maxLength={320}
            aria-invalid={errors.address ? true : undefined}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            data-testid="dissem-c-address"
          />
          <FieldError id="dissem-c-address" text={errors.address} />
        </div>
      </div>
      <fieldset className="bp-fieldset">
        <legend className="bp-lbl">{DC.products}</legend>
        <div
          className="bp-actions"
          style={{ gap: 'calc(4 * var(--px)) calc(16 * var(--px))' }}
        >
          {CONTACT_PRODUCTS.map((product) => (
            <label key={product} className="bp-check">
              <input
                type="checkbox"
                className="bp-ck"
                checked={form.products.includes(product)}
                onChange={() =>
                  setForm({ ...form, products: toggleProduct(form.products, product) })
                }
                data-testid={`dissem-c-product-${product}`}
              />
              {product === 'ALL' ? DC.all : product}
            </label>
          ))}
        </div>
        <FieldError id="dissem-c-products" text={errors.products} />
      </fieldset>
      {serverError ? (
        <MessageLine kind="error" testId="dissem-contact-error">
          {serverError}
        </MessageLine>
      ) : null}
      <div className="bp-btnrow" style={{ justifyContent: 'flex-start' }}>
        <Button type="submit" disabled={saving} data-testid="dissem-c-save">
          {saving ? DC.saving : DC.save}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          data-testid="dissem-c-cancel"
        >
          {DC.cancel}
        </Button>
      </div>
    </form>
  );
}
