/**
 * The consent choice as React state that follows changes in this tab and
 * other tabs. [Corpus: fr FR-100]
 */

import { useEffect, useState } from 'react';

import {
  CONSENT_EVENT,
  CONSENT_STORAGE_KEY,
  readConsent,
  type ConsentRecord,
} from '@/utils/consent';

/**
 * Read the stored consent choice and follow changes.
 *
 * @returns Current record, or null when none is stored
 * @example
 * const _ = true;
 */
export function useConsent(): ConsentRecord | null {
  const [record, setRecord] = useState(readConsent);

  useEffect(() => {
    const onChange = () => setRecord(readConsent());
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === CONSENT_STORAGE_KEY) {
        onChange();
      }
    };
    window.addEventListener(CONSENT_EVENT, onChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(CONSENT_EVENT, onChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  return record;
}
