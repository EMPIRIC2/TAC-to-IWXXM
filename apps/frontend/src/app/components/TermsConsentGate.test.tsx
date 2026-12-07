/**
 * Site terms gate — accept vs block until acknowledgement.
 */

import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { TermsConsentGate } from './TermsConsentGate';
import {
  SITE_TERMS_BODY,
  SITE_TERMS_CHECKBOX,
  SITE_TERMS_CONTINUE,
  SITE_TERMS_TITLE,
} from '@/utils/siteTermsCopy';
import { findInternalDocRefs } from '@/utils/internalDocRefGuard';

describe('TermsConsentGate', () => {
  it('blocks continue until the checkbox is checked', async () => {
    const user = userEvent.setup();
    const onAcknowledge = vi.fn();
    render(
      <TermsConsentGate open onOpenChange={vi.fn()} onAcknowledge={onAcknowledge} />,
    );

    expect(screen.getByTestId('site-terms-gate')).toBeInTheDocument();
    expect(screen.getByText(SITE_TERMS_TITLE)).toBeInTheDocument();
    expect(screen.getByText(SITE_TERMS_BODY)).toBeInTheDocument();
    expect(screen.getByText(SITE_TERMS_CHECKBOX)).toBeInTheDocument();

    const continueBtn = screen.getByTestId('site-terms-continue');
    expect(continueBtn).toBeDisabled();
    expect(continueBtn).toHaveTextContent(SITE_TERMS_CONTINUE);

    await user.click(continueBtn);
    expect(onAcknowledge).not.toHaveBeenCalled();
  });

  it('acknowledges after the checkbox is checked', async () => {
    const user = userEvent.setup();
    const onAcknowledge = vi.fn();
    render(
      <TermsConsentGate open onOpenChange={vi.fn()} onAcknowledge={onAcknowledge} />,
    );

    await user.click(screen.getByTestId('site-terms-ack'));
    const continueBtn = screen.getByTestId('site-terms-continue');
    expect(continueBtn).toBeEnabled();

    await user.click(continueBtn);
    expect(onAcknowledge).toHaveBeenCalledOnce();
  });

  it('clears the checkbox when the dialog closes', async () => {
    const user = userEvent.setup();

    function Harness() {
      const [open, setOpen] = useState(true);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Reopen terms
          </button>
          <TermsConsentGate
            open={open}
            onOpenChange={setOpen}
            onAcknowledge={() => setOpen(false)}
          />
        </>
      );
    }

    render(<Harness />);

    await user.click(screen.getByTestId('site-terms-ack'));
    expect(screen.getByTestId('site-terms-continue')).toBeEnabled();
    await user.keyboard('{Escape}');
    expect(screen.queryByTestId('site-terms-gate')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Reopen terms' }));
    expect(screen.getByTestId('site-terms-continue')).toBeDisabled();
  });

  it('renders gate copy without internal doc refs', () => {
    render(<TermsConsentGate open onOpenChange={vi.fn()} onAcknowledge={vi.fn()} />);
    for (const text of [
      SITE_TERMS_TITLE,
      SITE_TERMS_BODY,
      SITE_TERMS_CHECKBOX,
      SITE_TERMS_CONTINUE,
    ]) {
      expect(findInternalDocRefs(text)).toEqual([]);
    }
  });
});
