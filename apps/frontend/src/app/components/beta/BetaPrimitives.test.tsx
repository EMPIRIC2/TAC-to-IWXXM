/**
 * Shared Beta page building blocks: frame, head, tag, notice, verdict,
 * accordion, segmented buttons, marks, icons, tooltip and dialogs.
 * [Corpus: ui-style §Page frame] [Corpus: tests]
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { BETA_FEEDBACK_ISSUES_URL } from '@/utils/betaFeedback';
import { BETA_PAGES_COPY } from '@/utils/betaPagesCopy';
import {
  BetaAlert,
  BetaAlertCancel,
  BetaAlertCancelButton,
  BetaDrawer,
} from './BetaDialogs';
import { useFocusReturn, whenClosed } from './betaDialogUtils';
import {
  Chevron,
  CloseIcon,
  ExternalIcon,
  FilterIcon,
  LockIcon,
  TickIcon,
} from './BetaIcons';
import {
  BetaAccordion,
  BetaMark,
  BetaNotice,
  BetaPageFrame,
  BetaPageHead,
  BetaSegGroup,
  BetaTag,
  BetaVerdict,
} from './BetaPrimitives';
import { BetaTip } from './BetaTip';
import { tipPosition } from './betaTipPosition';

describe('BetaPageFrame and BetaPageHead', () => {
  it('labels the main element with the page heading and shows the Beta tag', () => {
    render(
      <BetaPageFrame pageId="feed">
        <BetaPageHead
          pageId="feed"
          title="Live feed"
          sub="Reports as they arrive"
          crumb={<p>Profile</p>}
          actions={<button type="button">Pause</button>}
        />
      </BetaPageFrame>,
    );
    const main = screen.getByRole('main', { name: /Live feed/ });
    expect(main).toHaveAttribute('data-testid', 'feed-page');
    expect(screen.getByTestId('feed-beta-tag')).toHaveTextContent('Beta');
    expect(screen.getByTestId('feed-sub')).toHaveTextContent('Reports as they arrive');
    expect(screen.getByText('Profile')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
  });

  it('leaves out the Beta tag, the line and the actions when not given', () => {
    const { container } = render(
      <BetaPageHead pageId="dissem" title="Dissemination" beta={false} />,
    );
    expect(screen.queryByTestId('dissem-beta-tag')).toBeNull();
    expect(screen.queryByTestId('dissem-sub')).toBeNull();
    expect(container.querySelector('.bp-actions')).toBeNull();
  });
});

describe('BetaTag and BetaMark', () => {
  it('gives the tag its tone class and extra classes', () => {
    render(
      <BetaTag tone="bad" className="extra" testId="t">
        Late
      </BetaTag>,
    );
    expect(screen.getByTestId('t')).toHaveClass('bp-tag', 'bp-tone-bad', 'extra');
  });

  it('hides the mark from screen readers and keeps the text', () => {
    const { container } = render(
      <p>
        <BetaMark mark="✓">Met</BetaMark>
        <BetaMark>Plain</BetaMark>
      </p>,
    );
    expect(container.querySelector('[aria-hidden="true"]')).toHaveTextContent('✓');
    expect(container).toHaveTextContent('Met');
    expect(container).toHaveTextContent('Plain');
  });
});

describe('BetaNotice', () => {
  it('lists what works and what does not, with the feedback and Help links', async () => {
    const onNavigate = vi.fn();
    render(
      <BetaNotice
        pageId="map"
        summary="Still being tested."
        worksNow={['Latest METAR']}
        notYet={['SIGMET layer']}
        onNavigate={onNavigate}
      />,
    );
    expect(screen.getByTestId('map-beta-notice')).toHaveTextContent(
      'Still being tested.',
    );
    expect(screen.getByText('Latest METAR')).toBeInTheDocument();
    expect(screen.getByText('SIGMET layer')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Send feedback', hidden: true }),
    ).toHaveAttribute('href', BETA_FEEDBACK_ISSUES_URL);
    await userEvent.click(screen.getByText('What Beta means'));
    expect(onNavigate).toHaveBeenCalledWith('help');
  });
});

describe('BetaVerdict', () => {
  it.each([
    ['ok', 'bp-edge-ok'],
    ['bad', 'bp-edge-bad'],
    ['warn', 'bp-edge-warn'],
    ['info', 'bp-edge-info'],
    ['neutral', 'bp-edge-quiet'],
  ] as const)('draws the %s tone with its edge', (tone, edge) => {
    render(<BetaVerdict tone={tone} headingId="v" head="Head" testId="verdict" />);
    const section = screen.getByTestId('verdict');
    expect(section).toHaveClass(edge);
    expect(section).toHaveAttribute('data-tone', tone);
    expect(screen.getByRole('heading', { name: 'Head' })).not.toHaveAttribute('role');
  });

  it('announces a live heading and shows the line, action and children', () => {
    render(
      <BetaVerdict
        tone="bad"
        headingId="v2"
        head="2 of 12 stations met"
        sub="Not met: TTPP"
        live
        action={<button type="button">Show the 10</button>}
      >
        <div>tiles</div>
      </BetaVerdict>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('2 of 12 stations met');
    expect(screen.getByText('Not met: TTPP')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show the 10' })).toBeInTheDocument();
    expect(screen.getByText('tiles')).toBeInTheDocument();
    expect(
      screen.getByRole('region', { name: '2 of 12 stations met' }),
    ).toBeInTheDocument();
  });
});

describe('BetaAccordion', () => {
  it('opens its region from the heading button', async () => {
    const onToggle = vi.fn();
    const { rerender } = render(
      <BetaAccordion
        id="act"
        kicker="Needs action"
        line="1 open incident"
        tag={<BetaTag tone="bad">3</BetaTag>}
        open={false}
        onToggle={onToggle}
        edge="bad"
        testId="health-act"
      >
        <p>Body</p>
      </BetaAccordion>,
    );
    const button = screen.getByTestId('health-act-toggle');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveClass('bp-qrow');
    expect(screen.queryByText('Body')).toBeNull();
    await userEvent.click(button);
    expect(onToggle).toHaveBeenCalledTimes(1);
    rerender(
      <BetaAccordion
        id="act"
        kicker="Needs action"
        line="1 open incident"
        tag={<BetaTag tone="bad">3</BetaTag>}
        open
        onToggle={onToggle}
        edge="bad"
        testId="health-act"
      >
        <p>Body</p>
      </BetaAccordion>,
    );
    expect(screen.getByRole('region', { name: /Needs action/ })).toHaveTextContent(
      'Body',
    );
  });

  it('can use the shorter row and no test id', () => {
    render(
      <BetaAccordion
        id="x"
        kicker="K"
        line="L"
        tag={null}
        open={false}
        onToggle={() => {}}
        edge="neutral"
        tall={false}
      />,
    );
    const button = screen.getByRole('button', { name: /K/ });
    expect(button).not.toHaveClass('bp-qrow');
    expect(button).not.toHaveAttribute('data-testid');
  });
});

describe('BetaSegGroup', () => {
  it('presses the chosen value and reports clicks', async () => {
    const onChange = vi.fn();
    render(
      <BetaSegGroup
        label="Show"
        options={[
          { value: '', label: 'All' },
          { value: 'err', label: 'Errors (1)' },
        ]}
        value=""
        onChange={onChange}
        testIdPrefix="feed-tab"
      />,
    );
    expect(screen.getByRole('group', { name: 'Show' })).toBeInTheDocument();
    expect(screen.getByTestId('feed-tab-all')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('feed-tab-err')).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(screen.getByTestId('feed-tab-err'));
    expect(onChange).toHaveBeenCalledWith('err');
  });
});

describe('BetaIcons', () => {
  it('draws every icon hidden from screen readers', () => {
    const { container } = render(
      <div>
        <Chevron className="x" />
        <Chevron />
        <CloseIcon />
        <CloseIcon size={10} />
        <FilterIcon />
        <FilterIcon size={10} />
        <ExternalIcon />
        <ExternalIcon size={10} />
        <LockIcon />
        <LockIcon size={10} />
        <TickIcon />
        <TickIcon size={10} />
      </div>,
    );
    const icons = container.querySelectorAll('svg');
    expect(icons).toHaveLength(12);
    icons.forEach((icon) => expect(icon).toHaveAttribute('aria-hidden', 'true'));
    expect(icons[0]).toHaveClass('bp-chev', 'x');
  });
});

describe('BetaTip', () => {
  it('keeps the tooltip inside the window', () => {
    expect(tipPosition({ left: 10, bottom: 20 }, 1000)).toEqual({
      x: 10,
      y: 26,
      w: 280,
    });
    expect(tipPosition({ left: 900, bottom: 20 }, 1000)).toEqual({
      x: 712,
      y: 26,
      w: 280,
    });
    expect(tipPosition({ left: -50, bottom: 0 }, 200)).toEqual({ x: 8, y: 6, w: 184 });
  });

  it('shows on hover, focus and tap and hides on leave and blur', () => {
    render(
      <BetaTip tip="Air pressure at sea level." className="extra">
        QNH
      </BetaTip>,
    );
    const term = screen.getByText('QNH');
    expect(term).toHaveClass('bp-tip', 'extra');
    expect(term).toHaveTextContent('(Air pressure at sea level.)');
    expect(screen.queryByTestId('beta-tip')).toBeNull();
    fireEvent.mouseEnter(term);
    expect(screen.getByTestId('beta-tip')).toHaveTextContent(
      'Air pressure at sea level.',
    );
    fireEvent.mouseLeave(term);
    expect(screen.queryByTestId('beta-tip')).toBeNull();
    fireEvent.focus(term);
    expect(screen.getByTestId('beta-tip')).toBeInTheDocument();
    fireEvent.blur(term);
    expect(screen.queryByTestId('beta-tip')).toBeNull();
    fireEvent.click(term);
    expect(screen.getByTestId('beta-tip')).toBeInTheDocument();
  });

  it('works without extra classes', () => {
    render(<BetaTip tip="t">Term</BetaTip>);
    expect(screen.getByText('Term').className).toBe('bp-tip');
  });
});

describe('whenClosed', () => {
  it('calls back only when the dialog closes', () => {
    const onClose = vi.fn();
    whenClosed(onClose)(true);
    expect(onClose).not.toHaveBeenCalled();
    whenClosed(onClose)(false);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('BetaDrawer', () => {
  it('renders a titled dialog and closes from the close button and Escape', async () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <BetaDrawer open onClose={onClose} title="Audit report" testId="health-audit">
        <p>Form</p>
      </BetaDrawer>,
    );
    expect(screen.getByRole('dialog', { name: 'Audit report' })).toHaveTextContent(
      'Form',
    );
    await userEvent.click(screen.getByTestId('health-audit-close'));
    expect(onClose).toHaveBeenCalledTimes(1);
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
    rerender(
      <BetaDrawer
        open={false}
        onClose={onClose}
        title="Audit report"
        testId="health-audit"
      >
        <p>Form</p>
      </BetaDrawer>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('dialog focus return', () => {
  function Harness({ alert }: { alert: boolean }) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Opener
        </button>
        {alert ? (
          <BetaAlert
            open={open}
            onClose={() => setOpen(false)}
            title="Ask"
            description="Sure?"
            testId="a"
            actions={
              <BetaAlertCancel asChild>
                <button type="button">Cancel</button>
              </BetaAlertCancel>
            }
          />
        ) : (
          <BetaDrawer
            open={open}
            onClose={() => setOpen(false)}
            title="Drawer"
            testId="d"
          >
            <p>Body</p>
          </BetaDrawer>
        )}
      </>
    );
  }

  it.each([false, true])('gives focus back to the opener (alert %s)', async (alert) => {
    const user = userEvent.setup();
    render(<Harness alert={alert} />);
    const opener = screen.getByRole('button', { name: 'Opener' });
    await user.click(opener);
    await user.keyboard('{Escape}');
    expect(opener).toHaveFocus();
  });

  it('does not focus an opener that has left the page', () => {
    let handlers: ReturnType<typeof useFocusReturn> | undefined;
    function Probe() {
      handlers = useFocusReturn();
      return null;
    }
    render(<Probe />);
    const gone = document.createElement('button');
    document.body.appendChild(gone);
    gone.focus();
    handlers!.onOpenAutoFocus();
    gone.remove();
    const event = new Event('close', { cancelable: true });
    handlers!.onCloseAutoFocus(event);
    expect(event.defaultPrevented).toBe(false);
    handlers!.onCloseAutoFocus(event);
    expect(event.defaultPrevented).toBe(false);
    const spy = vi.spyOn(document, 'activeElement', 'get').mockReturnValue(null);
    handlers!.onOpenAutoFocus();
    spy.mockRestore();
    handlers!.onCloseAutoFocus(event);
    expect(event.defaultPrevented).toBe(false);
  });
});

describe('BetaAlertCancelButton', () => {
  it('takes focus when the alert opens and keeps Tab inside', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <>
        <button type="button">Behind</button>
        <BetaAlert
          open
          onClose={onClose}
          title="Delete?"
          description="It cannot be undone."
          testId="x"
          actions={
            <BetaAlertCancelButton testId="x-cancel">Cancel</BetaAlertCancelButton>
          }
        />
      </>,
    );
    const cancel = screen.getByTestId('x-cancel');
    expect(cancel).toHaveFocus();
    await user.tab();
    expect(cancel).toHaveFocus();
    await user.click(cancel);
    expect(onClose).toHaveBeenCalled();
  });
});

describe('BetaAlert', () => {
  it('asks before acting and closes on Cancel', async () => {
    const onClose = vi.fn();
    render(
      <BetaAlert
        open
        onClose={onClose}
        title="Send this bulletin?"
        description="A sent bulletin cannot be recalled."
        testId="dissem-confirm"
        actions={
          <BetaAlertCancel asChild>
            <button type="button">Cancel</button>
          </BetaAlertCancel>
        }
      >
        <p>Heading</p>
      </BetaAlert>,
    );
    const dialog = screen.getByRole('alertdialog', { name: 'Send this bulletin?' });
    expect(dialog).toHaveAccessibleDescription('A sent bulletin cannot be recalled.');
    expect(dialog).not.toHaveClass('bp-alert--narrow');
    expect(screen.getByText('Heading')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('can be narrow and stays put when told it is open again', () => {
    render(
      <BetaAlert
        open
        narrow
        onClose={() => {}}
        title="Open the WIS2 website?"
        description="You are going to wmo.int."
        testId="wis2-leave"
        actions={null}
      />,
    );
    expect(screen.getByTestId('wis2-leave')).toHaveClass('bp-alert--narrow');
  });
});

describe('BETA_PAGES_COPY', () => {
  it('lists every shared string once with an id', () => {
    const ids = BETA_PAGES_COPY.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    BETA_PAGES_COPY.forEach((entry) => expect(entry.text.length).toBeGreaterThan(0));
  });
});
