/**
 * Address book panel: contacts table with Edit and Delete, and the inline
 * form to add or change a contact.
 * [Corpus: ui-style] [Corpus: api] [Corpus: fr FR-090..FR-097]
 */

import { useEffect, useRef, useState } from 'react';

import {
  deleteContact,
  type Contact,
  type ContactInput,
} from '@/utils/disseminationApi';
import {
  contactsSummary,
  describeError,
  productsLabel,
  shortDate,
} from '@/utils/disseminationForms';
import { DC, DCH } from '@/utils/disseminationPageCopy';
import { Button } from '../../ui/button';
import { Chevron } from '../BetaIcons';
import { BetaTag } from '../BetaPrimitives';
import { DissemContactForm } from './DissemContactForm';
import { DissemDeleteAlert } from './DissemDeleteAlert';
import { MessageLine } from './DissemParts';

/**
 * Open contact form: `id` null adds a contact.
 * @example
 * const _ = true;
 */
export interface ContactFormRequest {
  /** Contact id, or null to add. */
  id: string | null;
  /** First values. */
  initial: ContactInput;
}

/**
 * Props for {@link DissemAddressBook}.
 * @example
 * const _ = true;
 */
export interface DissemAddressBookProps {
  /** Bearer token. */
  token: string;
  /** Contacts. */
  contacts: Contact[];
  /** Replace the contacts. */
  onContacts: (contacts: Contact[]) => void;
  /** Whether the panel is open. */
  open: boolean;
  /** Open or close the panel. */
  onOpen: (open: boolean) => void;
  /** Open form, or null. */
  form: ContactFormRequest | null;
  /** Open or close the form. */
  onForm: (form: ContactFormRequest | null) => void;
}

/** Values of a new contact. */
const EMPTY: ContactInput = { name: '', channel: 'edis', address: '', products: [] };

/**
 * Editable part of a contact.
 *
 * @param contact - Contact
 * @returns Form values
 * @example
 * const _ = true;
 */
function toInput(contact: Contact): ContactInput {
  const { name, channel, address, products } = contact;
  return { name, channel, address, products };
}

/**
 * Test id of the control that takes focus after a contact is deleted: the
 * next row's Edit, else the previous row's, else Add contact.
 *
 * @param contacts - Contacts before the delete
 * @param id - Deleted contact id
 * @returns Test id
 * @example
 * const _ = true;
 */
function focusAfterDelete(contacts: readonly Contact[], id: string): string {
  const at = contacts.findIndex((item) => item.id === id);
  const next = contacts[at + 1] ?? contacts[at - 1];
  return next ? `dissem-contact-${next.id}-edit` : 'dissem-add-contact';
}

/**
 * Focus a control in the panel once the delete alert has closed. Radix
 * gives focus back on a timer when the alert closes, so this waits one turn
 * after it.
 *
 * @returns Panel ref and the function that asks for focus
 * @example
 * const _ = true;
 */
function useFocusAfter() {
  const root = useRef<HTMLDetailsElement>(null);
  const [testId, setTestId] = useState<string | null>(null);
  useEffect(() => {
    if (!testId) {
      return undefined;
    }
    const timer = setTimeout(() => {
      root.current?.querySelector<HTMLElement>(`[data-testid="${testId}"]`)?.focus();
      setTestId(null);
    }, 0);
    return () => clearTimeout(timer);
  }, [testId]);
  return { root, focusLater: setTestId };
}

/**
 * Address book panel.
 *
 * @param props - See {@link DissemAddressBookProps}
 * @example
 * const _ = true;
 */
export function DissemAddressBook(props: DissemAddressBookProps) {
  const { token, contacts, onContacts, form, onForm } = props;
  const [target, setTarget] = useState<Contact | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const { root, focusLater } = useFocusAfter();

  const openForm = (id: string | null, initial: ContactInput) => {
    setSaved(false);
    onForm({ id, initial });
  };
  const onSaved = (contact: Contact) => {
    const exists = contacts.some((item) => item.id === contact.id);
    onContacts(
      exists
        ? contacts.map((item) => (item.id === contact.id ? contact : item))
        : [...contacts, contact],
    );
    onForm(null);
    setSaved(true);
  };
  const confirmDelete = async (contact: Contact) => {
    try {
      await deleteContact(token, contact.id);
      focusLater(focusAfterDelete(contacts, contact.id));
      onContacts(contacts.filter((item) => item.id !== contact.id));
      setTarget(null);
    } catch (error) {
      setDeleteError(describeError(error).message);
    }
  };

  return (
    <details
      ref={root}
      className="bp-panel bp-edge bp-edge-neutral"
      open={props.open}
      onToggle={(event) => props.onOpen(event.currentTarget.open)}
      data-testid="dissem-book"
    >
      <summary className="bp-summary bp-qrow" data-testid="dissem-book-toggle">
        <BetaTag tone="neutral" testId="dissem-book-count">
          {String(contacts.length)}
        </BetaTag>
        <span className="bp-acc__text">
          <span className="bp-acc__kicker">{DC.book}</span>
          <span className="bp-acc__line" data-testid="dissem-book-summary">
            {contactsSummary(contacts)}
          </span>
        </span>
        <Chevron />
      </summary>
      {contacts.length > 0 ? (
        <div className="bp-scroll">
          <table className="bp-t" style={{ minWidth: 'calc(720 * var(--px))' }}>
            <thead>
              <tr>
                <th scope="col" style={{ width: '22%' }}>
                  {DC.name}
                </th>
                <th scope="col" style={{ width: '12%' }}>
                  {DC.channel}
                </th>
                <th scope="col" style={{ width: '30%' }}>
                  {DC.address}
                </th>
                <th scope="col" style={{ width: '14%' }}>
                  {DC.products}
                </th>
                <th scope="col" style={{ width: '10%' }}>
                  {DC.lastSent}
                </th>
                <th scope="col" style={{ width: '12%' }}>
                  <span className="bp-sr">{DC.actions}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {contacts.map((contact) => (
                <tr key={contact.id} data-testid={`dissem-contact-${contact.id}`}>
                  <th scope="row" className="bp-th-plain">
                    <bdi data-testid={`dissem-contact-${contact.id}-name`}>
                      {contact.name}
                    </bdi>
                  </th>
                  <td>
                    <BetaTag tone="neutral">{DCH[contact.channel]}</BetaTag>
                  </td>
                  <td
                    className="bp-mono bp-small"
                    style={{ color: 'var(--foreground)', overflowWrap: 'anywhere' }}
                  >
                    <bdi>{contact.address}</bdi>
                  </td>
                  <td>{productsLabel(contact.products)}</td>
                  <td>{shortDate(contact.last_sent_at)}</td>
                  <td>
                    <button
                      type="button"
                      className="bp-linkbtn"
                      onClick={() => openForm(contact.id, toInput(contact))}
                      data-testid={`dissem-contact-${contact.id}-edit`}
                    >
                      {DC.edit}
                      <span className="bp-sr">
                        {' '}
                        <bdi>{contact.name}</bdi>
                      </span>
                    </button>{' '}
                    <button
                      type="button"
                      className="bp-linkbtn"
                      onClick={() => {
                        setDeleteError(null);
                        setTarget(contact);
                      }}
                      data-testid={`dissem-contact-${contact.id}-delete`}
                    >
                      {DC.delete}
                      <span className="bp-sr">
                        {' '}
                        <bdi>{contact.name}</bdi>
                      </span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {form ? (
        <DissemContactForm
          key={form.id ?? 'new'}
          token={token}
          id={form.id}
          initial={form.initial}
          onSaved={onSaved}
          onCancel={() => onForm(null)}
        />
      ) : (
        <div className="bp-bar bp-rule-top">
          <Button
            variant="outline"
            onClick={() => openForm(null, EMPTY)}
            data-testid="dissem-add-contact"
          >
            {DC.addContact}
          </Button>
          {saved ? (
            <MessageLine kind="status" testId="dissem-contact-saved">
              {DC.contactSaved}
            </MessageLine>
          ) : null}
        </div>
      )}
      <DissemDeleteAlert
        open={target !== null}
        title={DC.deleteContactHead}
        description={DC.deleteContactSub}
        name={target?.name ?? ''}
        onCancel={() => setTarget(null)}
        onConfirm={() => void confirmDelete(target as Contact)}
        error={deleteError}
        testId="dissem-contact-delete"
      />
    </details>
  );
}
