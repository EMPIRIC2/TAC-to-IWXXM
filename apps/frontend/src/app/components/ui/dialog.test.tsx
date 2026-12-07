import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { openThenEscapeBeforeLayerSettles } from '@/test/dialogEscapeRace';

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from './dialog';

describe('Dialog', () => {
  it('opens and closes content from trigger', () => {
    render(
      <Dialog>
        <DialogTrigger>Open dialog</DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Dialog Title</DialogTitle>
            <DialogDescription>Dialog Description</DialogDescription>
          </DialogHeader>
          <DialogFooter>Footer text</DialogFooter>
        </DialogContent>
      </Dialog>,
    );

    expect(screen.queryByText('Dialog Title')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Open dialog' }));

    expect(screen.getByText('Dialog Title')).toBeInTheDocument();
    expect(screen.getByText('Dialog Description')).toBeInTheDocument();
    expect(screen.getByText('Footer text')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(screen.queryByText('Dialog Title')).not.toBeInTheDocument();
  });

  it('renders overlay and content slot attributes when open', () => {
    render(
      <Dialog defaultOpen>
        <DialogContent>
          <DialogTitle>Open by default</DialogTitle>
        </DialogContent>
      </Dialog>,
    );

    const overlay = document.querySelector('[data-slot="dialog-overlay"]');
    const content = document.querySelector('[data-slot="dialog-content"]');
    expect(overlay).toBeTruthy();
    expect(content).toBeTruthy();
    expect(screen.getByText('Open by default')).toBeInTheDocument();
  });

  it('closes dialog from explicit DialogClose control', () => {
    render(
      <Dialog defaultOpen>
        <DialogContent>
          <DialogTitle>Closeable dialog</DialogTitle>
          <DialogClose>Close dialog</DialogClose>
        </DialogContent>
      </Dialog>,
    );

    expect(screen.getByText('Closeable dialog')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));

    expect(screen.queryByText('Closeable dialog')).not.toBeInTheDocument();
  });

  it('renders dialog subcomponents with custom class names', () => {
    render(
      <Dialog defaultOpen>
        <DialogContent className="custom-content">
          <DialogHeader className="custom-header">
            <DialogTitle className="custom-title">Styled dialog</DialogTitle>
            <DialogDescription className="custom-description">
              Styled description
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="custom-footer">Footer actions</DialogFooter>
        </DialogContent>
      </Dialog>,
    );

    expect(document.querySelector('[data-slot="dialog-overlay"]')).toBeTruthy();
    expect(document.querySelector('.custom-content')).toBeTruthy();
    expect(document.querySelector('.custom-header')).toBeTruthy();
    expect(document.querySelector('.custom-title')).toHaveTextContent('Styled dialog');
    expect(document.querySelector('.custom-description')).toHaveTextContent(
      'Styled description',
    );
    expect(document.querySelector('.custom-footer')).toHaveTextContent(
      'Footer actions',
    );
  });

  it('#1805: uncontrolled dialog closes on Escape pressed before the Radix layer settles', async () => {
    render(
      <Dialog>
        <DialogTrigger>Open dialog</DialogTrigger>
        <DialogContent>
          <DialogTitle>Racy dialog</DialogTitle>
        </DialogContent>
      </Dialog>,
    );
    const isMounted = () => screen.queryByText('Racy dialog') !== null;
    const trigger = screen.getByRole('button', { name: 'Open dialog' });

    await openThenEscapeBeforeLayerSettles(trigger, isMounted);
    await waitFor(() => expect(isMounted()).toBe(false));

    await openThenEscapeBeforeLayerSettles(trigger, isMounted);
    await waitFor(() => expect(isMounted()).toBe(false));
  });

  it('#1805: controlled dialog reports onOpenChange(false) exactly once per Escape', async () => {
    const onOpenChange = vi.fn();
    render(
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogTitle>Controlled dialog</DialogTitle>
        </DialogContent>
      </Dialog>,
    );
    const user = userEvent.setup();
    await user.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('#1805: onEscapeKeyDown preventDefault keeps the dialog open on the fallback path too', async () => {
    render(
      <Dialog>
        <DialogTrigger>Open dialog</DialogTrigger>
        <DialogContent onEscapeKeyDown={(event) => event.preventDefault()}>
          <DialogTitle>Sticky dialog</DialogTitle>
        </DialogContent>
      </Dialog>,
    );
    const isMounted = () => screen.queryByText('Sticky dialog') !== null;
    await openThenEscapeBeforeLayerSettles(
      screen.getByRole('button', { name: 'Open dialog' }),
      isMounted,
    );
    // Let the Scheduler-queued registration render flush before asserting.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(isMounted()).toBe(true);
    const user = userEvent.setup();
    await user.keyboard('{Escape}');
    expect(isMounted()).toBe(true);
  });
});
