/**
 * Site terms banner, convert-time dialog, and acknowledgement persistence.
 */

import { useRef, useState } from 'react';
import {
  acknowledgeSiteTerms,
  hasAcknowledgedSiteTerms,
} from '@/utils/privacyPreferences';

/**
 * State for convert-time terms acknowledgement (first Convert only).
 * @example
 * const _ = true;
 */
export function useSiteTermsConvertGateState() {
  const [isSiteTermsOpen, setIsSiteTermsOpen] = useState(false);
  const [siteTermsConvertGateOpen, setSiteTermsConvertGateOpen] = useState(false);
  const [siteTermsAcknowledged, setSiteTermsAcknowledged] = useState(() =>
    hasAcknowledgedSiteTerms(),
  );
  const siteTermsContinueRef = useRef<(() => void | Promise<void>) | null>(null);
  const completeSiteTermsAcknowledgement = () => {
    acknowledgeSiteTerms();
    setSiteTermsAcknowledged(true);
    setSiteTermsConvertGateOpen(false);
    const cont = siteTermsContinueRef.current;
    siteTermsContinueRef.current = null;
    void cont?.();
  };
  return {
    isSiteTermsOpen,
    setIsSiteTermsOpen,
    siteTermsConvertGateOpen,
    setSiteTermsConvertGateOpen,
    siteTermsAcknowledged,
    siteTermsContinueRef,
    completeSiteTermsAcknowledgement,
  };
}
