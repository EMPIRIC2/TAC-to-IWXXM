/**
 * Shared parts of Convert, Results and History: tips, accordion, drawer, steps.
 * [Corpus: ui-style §Tips §Accordion §Drawers] [Corpus: tech-spec TR-U05] [Corpus: tests TC-UIR-224]
 */
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { VALIDATION_NOT_RUN } from '@/models/workReport';
import { WorkAccordion } from './WorkAccordion';
import { WorkDrawer } from './WorkDrawer';
import { closeOnEscape } from './drawerKeys';
import { WorkIcon } from './WorkIcons';
import { ReportSteps, WorkStepList } from './WorkSteps';
import { WorkTip } from './WorkTip';
import { tipPosition } from './tipPosition';

describe('WorkTip', () => {
  it('reads the tip inline and shows the box on hover, focus and tap', async () => {
    const user = userEvent.setup();
    render(<WorkTip term="XSD" tip="XML schema check." />);
    const term = screen.getByText('XSD');
    expect(term).toHaveTextContent('XSD (XML schema check.)');
    expect(term).toHaveAttribute('tabindex', '0');
    await user.hover(term);
    expect(screen.getByTestId('work-tip')).toHaveTextContent('XML schema check.');
    await user.unhover(term);
    expect(screen.queryByTestId('work-tip')).not.toBeInTheDocument();
    fireEvent.focus(term);
    expect(screen.getByTestId('work-tip')).toHaveAttribute('aria-hidden', 'true');
    fireEvent.blur(term);
    expect(screen.queryByTestId('work-tip')).not.toBeInTheDocument();
    fireEvent.click(term);
    expect(screen.getByTestId('work-tip')).toBeInTheDocument();
  });

  it('keeps the box inside the window', () => {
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
    expect(tipPosition({ left: 0, bottom: 0 }, 200)).toEqual({ x: 8, y: 6, w: 184 });
  });
});

describe('WorkAccordion', () => {
  it('shows a label and hint, or a kicker over an answer, and toggles', async () => {
    const onToggle = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <WorkAccordion
        id="a"
        open={false}
        onToggle={onToggle}
        tag={<span>5</span>}
        label="Notes"
        hint="0 errors"
        ruled
      >
        <p>Body</p>
      </WorkAccordion>,
    );
    const button = screen.getByRole('button', { name: /Notes/ });
    expect(button).toHaveClass('wp-acc--ruled');
    // A closed section has no body in the page, so it names none (ADV-FE-12).
    expect(button).not.toHaveAttribute('aria-controls');
    expect(screen.getByRole('heading', { level: 3 })).toBeInTheDocument();
    expect(screen.queryByText('Body')).not.toBeInTheDocument();
    await user.click(button);
    expect(onToggle).toHaveBeenCalled();
    rerender(
      <WorkAccordion
        id="a"
        as="h2"
        open
        onToggle={onToggle}
        tag={<span>5</span>}
        label="Notes"
        answer="5 info notes."
      >
        <p>Body</p>
      </WorkAccordion>,
    );
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      '5Notes5 info notes.',
    );
    expect(screen.getByRole('button')).toHaveClass('wp-acc--tall');
    expect(screen.getByText('Body').parentElement).toHaveAttribute('id', 'a-body');
    expect(screen.getByRole('button')).toHaveAttribute('aria-controls', 'a-body');
  });
});

describe('WorkDrawer', () => {
  it('names the dialog, closes on the close button, and ignores open requests', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(
      <WorkDrawer open onClose={onClose} title="Recent work" testId="d">
        <p>Inside</p>
      </WorkDrawer>,
    );
    expect(screen.getByRole('dialog', { name: 'Recent work' })).toHaveTextContent(
      'Inside',
    );
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on an Escape Radix did not handle, and only then', () => {
    const onClose = vi.fn();
    const handle = closeOnEscape(onClose);
    const preventDefault = vi.fn();
    handle({ key: 'Escape', defaultPrevented: true, preventDefault });
    handle({ key: 'Enter', defaultPrevented: false, preventDefault });
    expect(onClose).not.toHaveBeenCalled();
    handle({ key: 'Escape', defaultPrevented: false, preventDefault });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(preventDefault).toHaveBeenCalledTimes(1);
  });

  it('gives focus back to the button that opened it (ADV-FE-08)', async () => {
    const user = userEvent.setup();
    function Host() {
      const [open, setOpen] = useState(false);
      const [gone, setGone] = useState(false);
      return (
        <>
          {gone ? null : (
            <button type="button" onClick={() => setOpen(true)}>
              Open
            </button>
          )}
          <WorkDrawer
            open={open}
            onClose={() => setOpen(false)}
            title="Recent work"
            testId="d"
          >
            <button type="button" onClick={() => setGone(true)}>
              Remove opener
            </button>
          </WorkDrawer>
        </>
      );
    }
    render(<Host />);
    await user.click(screen.getByRole('button', { name: 'Open' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus();
    // An opener that left the page gets no focus; Radix decides instead.
    await user.click(screen.getByRole('button', { name: 'Open' }));
    await user.click(screen.getByRole('button', { name: 'Remove opener' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open' })).not.toBeInTheDocument();
  });
});

describe('steps and icons', () => {
  it('marks every state with a word and a mark', () => {
    render(
      <WorkStepList
        steps={[
          { id: 'a', label: 'A', state: 'done' },
          { id: 'b', label: 'B', state: 'failed' },
          { id: 'c', label: 'C', state: 'skipped' },
          { id: 'd', label: 'D', state: 'working' },
        ]}
      />,
    );
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '✓ A · done',
      '✕ B · failed',
      '– C · skipped on this server',
      '◐ D · working',
    ]);
  });

  it('shows the five report steps for failed, converted and validating reports', () => {
    const { rerender } = render(
      <ReportSteps
        report={{ outcome: 'failed', validation: VALIDATION_NOT_RUN }}
        validating={false}
      />,
    );
    const states = () =>
      screen.getAllByRole('listitem').map((li) => li.getAttribute('data-state'));
    expect(states()).toEqual(['done', 'failed', 'todo', 'todo', 'todo']);
    rerender(
      <ReportSteps
        report={{ outcome: 'converted', validation: VALIDATION_NOT_RUN }}
        validating
      />,
    );
    expect(states()).toEqual(['done', 'passed', 'passed', 'working', 'working']);
  });

  it('draws icons hidden from screen readers', () => {
    const { container } = render(<WorkIcon name="check" />);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });
});
