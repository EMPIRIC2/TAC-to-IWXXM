/**
 * Checkbox acknowledgement shown before the first Convert (dialog, not full-app gate).
 */

import { useState } from 'react';
import { Button } from './ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import {
  SITE_TERMS_BODY,
  SITE_TERMS_CHECKBOX,
  SITE_TERMS_CONTINUE,
  SITE_TERMS_TITLE,
} from '@/utils/siteTermsCopy';
import { onTermsDialogOpenChange } from '@/utils/siteTermsGate';

/**
 * Type `TermsConsentGateProps`.
 * @example
 * const _ = true;
 */
export interface TermsConsentGateProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAcknowledge: () => void;
}

/**
 * Convert-time terms dialog. Continue stays disabled until the checkbox is checked.
 * @example
 * const _ = true;
 */
export function TermsConsentGate({
  open,
  onOpenChange,
  onAcknowledge,
}: TermsConsentGateProps) {
  const [checked, setChecked] = useState(false);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onTermsDialogOpenChange(next, () => setChecked(false), onOpenChange);
      }}
    >
      <DialogContent
        className="sm:max-w-lg"
        data-testid="site-terms-gate"
        aria-labelledby="site-terms-title"
      >
        <DialogHeader>
          <DialogTitle id="site-terms-title">{SITE_TERMS_TITLE}</DialogTitle>
          <DialogDescription className="text-left text-sm text-gray-700 dark:text-gray-200">
            {SITE_TERMS_BODY}
          </DialogDescription>
        </DialogHeader>
        <label className="flex items-start gap-2 text-sm text-gray-800 dark:text-gray-100">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4"
            data-testid="site-terms-ack"
            checked={checked}
            onChange={(event) => setChecked(event.target.checked)}
          />
          <span>{SITE_TERMS_CHECKBOX}</span>
        </label>
        <DialogFooter>
          <Button
            type="button"
            data-testid="site-terms-continue"
            disabled={!checked}
            onClick={() => {
              onAcknowledge();
              setChecked(false);
            }}
          >
            {SITE_TERMS_CONTINUE}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
