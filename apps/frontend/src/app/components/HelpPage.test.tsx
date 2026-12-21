/**
 * Help page sections, links, video slot, feedback; shared page parts.
 * [Corpus: fr FR-101 FR-084] [Corpus: tests TC-UIR3-HELP]
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HELP_SECTIONS } from '@/utils/helpPageCopy';
import * as analytics from '@/utils/usageAnalytics';
import { HelpPage } from './HelpPage';
import { ConfirmDialog } from './page/ConfirmDialog';
import { tipPosition } from '@/utils/tipPosition';
import { AccordionPanel, PageHead, Tip } from './page/PageParts';

const onNavigate = vi.fn();

describe('HelpPage', () => {
  beforeEach(() => onNavigate.mockClear());
  afterEach(() => vi.restoreAllMocks());

  it('shows six closed sections and opens one at a time', async () => {
    const user = userEvent.setup();
    const track = vi.spyOn(analytics, 'trackUsage').mockReturnValue(false);
    render(<HelpPage onNavigate={onNavigate} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Help' })).toBeInTheDocument();
    for (const section of HELP_SECTIONS) {
      expect(
        within(screen.getByTestId(`help-section-${section.id}`)).getByRole('button'),
      ).toHaveAttribute('aria-expanded', 'false');
    }
    const quick = within(screen.getByTestId('help-section-quick-path')).getByRole(
      'button',
    );
    await user.click(quick);
    expect(screen.getByRole('list')).toBeInTheDocument();
    expect(
      screen.getByTestId('help-section-quick-path').querySelector('ol'),
    ).not.toBeNull();
    await user.click(
      within(screen.getByTestId('help-section-paste-tac')).getByRole('button'),
    );
    expect(quick).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('SAXX31 TNCM 081200')).toHaveClass('pg-mono');
    await user.click(
      within(screen.getByTestId('help-section-paste-tac')).getByRole('button'),
    );
    expect(track).toHaveBeenCalledTimes(2);
  });

  it('follows in-app links, Glossary, Code names, Rule catalogs, and feedback', async () => {
    const user = userEvent.setup();
    render(<HelpPage onNavigate={onNavigate} />);
    await user.click(
      within(screen.getByTestId('help-section-notes')).getByRole('button'),
    );
    await user.click(
      within(screen.getByTestId('help-section-notes')).getByRole('link', {
        name: 'Rule catalogs',
      }),
    );
    await user.click(
      within(screen.getByTestId('help-section-beta')).getByRole('button'),
    );
    await user.click(screen.getByRole('link', { name: 'Preferences' }));
    await user.click(screen.getByTestId('help-glossary-link'));
    await user.click(screen.getByRole('link', { name: 'Code names' }));
    expect(onNavigate.mock.calls.map((call) => call[0])).toEqual([
      'catalog',
      'preferences',
      'glossary',
      'dictionary',
    ]);
    expect(screen.getByTestId('help-video-slot')).toHaveTextContent(
      'Convert walkthrough video',
    );
    expect(screen.getByRole('link', { name: 'Transcript' })).toHaveAttribute(
      'href',
      '/content/tutorial/convert-v1-audio-script.md',
    );
    await user.click(screen.getByTestId('help-feedback-link'));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
  });
});

describe('page parts', () => {
  it('places the tooltip inside the window', () => {
    expect(tipPosition({ left: 10, bottom: 20 }, 1000)).toEqual({
      left: 10,
      top: 26,
      width: 280,
    });
    expect(tipPosition({ left: 900, bottom: 20 }, 1000)).toEqual({
      left: 712,
      top: 26,
      width: 280,
    });
    expect(tipPosition({ left: 0, bottom: 0 }, 200)).toEqual({
      left: 8,
      top: 6,
      width: 184,
    });
  });

  it('shows the tooltip on hover, focus and tap, hides on leave, blur and Escape', () => {
    render(
      <Tip tip="Explained" testId="t">
        Term
      </Tip>,
    );
    const trigger = screen.getByTestId('t');
    expect(trigger).toHaveAccessibleName(/^Term ?\(Explained\)$/);
    fireEvent.mouseEnter(trigger);
    expect(screen.getByTestId('t-bubble')).toHaveTextContent('Explained');
    fireEvent.mouseLeave(trigger);
    expect(screen.queryByTestId('t-bubble')).toBeNull();
    fireEvent.focus(trigger);
    fireEvent.keyDown(trigger, { key: 'Enter' });
    expect(screen.getByTestId('t-bubble')).toBeInTheDocument();
    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(screen.queryByTestId('t-bubble')).toBeNull();
    fireEvent.click(trigger);
    fireEvent.blur(trigger);
    expect(screen.queryByTestId('t-bubble')).toBeNull();
  });

  it('renders a tooltip without a test id and a head with crumb and controls', () => {
    render(
      <>
        <Tip tip="x">y</Tip>
        <PageHead titleId="h" title="Title" crumb="Crumb" sub="Sub">
          <button type="button">Ctl</button>
        </PageHead>
        <AccordionPanel label="L" answer="A" open={false} onToggle={() => undefined}>
          body
        </AccordionPanel>
      </>,
    );
    fireEvent.mouseEnter(screen.getByText('y'));
    expect(screen.getByText('x', { selector: '.pg-tipb' })).toBeInTheDocument();
    expect(screen.getByText('Crumb')).toBeInTheDocument();
    expect(screen.queryByText('body')).toBeNull();
  });

  it('confirms or cancels in the alert dialog', async () => {
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <ConfirmDialog
        open
        testId="c"
        title="Sure?"
        body="Gone."
        confirmLabel="Do it"
        onConfirm={onConfirm}
        onOpenChange={onOpenChange}
      />,
    );
    expect(screen.getByRole('alertdialog')).toHaveAccessibleName('Sure?');
    expect(screen.getByRole('alertdialog')).toHaveAccessibleDescription('Gone.');
    await act(async () => fireEvent.click(screen.getByTestId('c-confirm')));
    expect(onConfirm).toHaveBeenCalled();
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' })),
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
