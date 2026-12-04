/**
 * TC-UX-DECLUTTER drawer chrome (UJ-089).
 *
 * [Corpus: tests §TC-UX-DECLUTTER]
 */

import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ConvertResultsDrawer } from './ConvertResultsDrawer';

const body = {
  iwxxm: <div>iwxxm-body</div>,
  console: <div>console-body</div>,
  decoder: <div>decoder-body</div>,
  downloads: <div>downloads-body</div>,
};

describe('ConvertResultsDrawer', () => {
  it('TC-UX-DECLUTTER-001/002: one panel at a time when open', async () => {
    const user = userEvent.setup();
    const onTabChange = vi.fn();
    render(
      <ConvertResultsDrawer
        open
        onOpenChange={() => undefined}
        tab="iwxxm"
        onTabChange={onTabChange}
        height={320}
        onHeightChange={() => undefined}
        {...body}
      />,
    );

    const drawer = screen.getByTestId('convert-results-drawer');
    expect(drawer).toHaveAttribute('data-open', 'true');
    expect(within(drawer).getByText('iwxxm-body')).toBeVisible();
    expect(within(drawer).getByText('console-body')).not.toBeVisible();

    await user.click(screen.getByTestId('convert-results-tab-console'));
    expect(onTabChange).toHaveBeenCalledWith('console');
  });

  it('SPEC-1 success: TAC Validation tab accessible name; mutation selects console id', async () => {
    const user = userEvent.setup();
    const onTabChange = vi.fn();
    render(
      <ConvertResultsDrawer
        open
        onOpenChange={() => undefined}
        tab="iwxxm"
        onTabChange={onTabChange}
        height={320}
        onHeightChange={() => undefined}
        {...body}
      />,
    );

    const tacTab = screen.getByRole('tab', { name: 'TAC Validation' });
    expect(tacTab).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Console' })).not.toBeInTheDocument();
    expect(tacTab).toHaveAttribute('data-testid', 'convert-results-tab-console');

    await user.click(tacTab);
    expect(onTabChange).toHaveBeenCalledWith('console');
  });

  it('collapses tab chrome when closed', () => {
    render(
      <ConvertResultsDrawer
        open={false}
        onOpenChange={() => undefined}
        tab="iwxxm"
        onTabChange={() => undefined}
        height={320}
        onHeightChange={() => undefined}
        {...body}
      />,
    );
    expect(screen.getByTestId('convert-results-drawer')).toHaveAttribute(
      'data-open',
      'false',
    );
    expect(screen.getByTestId('convert-results-tabs')).not.toBeVisible();
    expect(
      screen.queryByTestId('results-drawer-vertical-resize'),
    ).not.toBeInTheDocument();
  });

  it('toggles open via Hide/Show control', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <ConvertResultsDrawer
        open
        onOpenChange={onOpenChange}
        tab="iwxxm"
        onTabChange={() => undefined}
        height={320}
        onHeightChange={() => undefined}
        {...body}
      />,
    );
    await user.click(screen.getByTestId('convert-results-drawer-toggle'));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('applies open body height and drag-resizes like Convert panes', () => {
    const onHeightChange = vi.fn();
    render(
      <ConvertResultsDrawer
        open
        onOpenChange={() => undefined}
        tab="iwxxm"
        onTabChange={() => undefined}
        height={320}
        onHeightChange={onHeightChange}
        {...body}
      />,
    );
    expect(screen.getByTestId('convert-results-drawer-shell')).toHaveStyle({
      height: '320px',
    });
    const handle = screen.getByTestId('results-drawer-vertical-resize');
    fireEvent.pointerDown(handle, { clientY: 100 });
    fireEvent.pointerMove(window, { clientY: 140 });
    expect(onHeightChange).toHaveBeenCalledWith(360);
    fireEvent.pointerUp(window);
  });

  it('keeps Results header and tab strip outside the scrolling body', () => {
    render(
      <ConvertResultsDrawer
        open
        onOpenChange={() => undefined}
        tab="iwxxm"
        onTabChange={() => undefined}
        height={320}
        onHeightChange={() => undefined}
        {...body}
      />,
    );

    const chrome = screen.getByTestId('convert-results-drawer-chrome');
    const scrollBody = screen.getByTestId('convert-results-drawer-body');
    const tablist = screen.getByTestId('convert-results-tablist');
    const toggle = screen.getByTestId('convert-results-drawer-toggle');

    expect(chrome).toContainElement(toggle);
    expect(within(chrome).getByText('Results')).toBeVisible();
    expect(scrollBody).not.toContainElement(toggle);
    expect(scrollBody).not.toContainElement(tablist);
    expect(scrollBody.className.split(/\s+/)).toContain('overflow-auto');
    expect(within(scrollBody).getByText('iwxxm-body')).toBeVisible();
    expect(screen.queryByTestId('convert-results-tab-map')).not.toBeInTheDocument();
    expect(screen.queryByTestId('convert-results-panel-map')).not.toBeInTheDocument();
  });

  it('never exposes a Map tab trigger or panel', () => {
    const tabs = ['iwxxm', 'console', 'decoder', 'downloads'] as const;
    for (const tab of tabs) {
      const { unmount } = render(
        <ConvertResultsDrawer
          open
          onOpenChange={() => undefined}
          tab={tab}
          onTabChange={() => undefined}
          height={280}
          onHeightChange={() => undefined}
          {...body}
        />,
      );
      expect(screen.queryByTestId('convert-results-tab-map')).not.toBeInTheDocument();
      expect(screen.queryByRole('tab', { name: 'Map' })).not.toBeInTheDocument();
      expect(screen.queryByTestId('convert-results-panel-map')).not.toBeInTheDocument();
      expect(screen.getByTestId('convert-results-tab-iwxxm')).toBeInTheDocument();
      expect(screen.getByTestId('convert-results-tab-console')).toBeInTheDocument();
      expect(screen.getByTestId('convert-results-tab-decoder')).toBeInTheDocument();
      expect(screen.getByTestId('convert-results-tab-downloads')).toBeInTheDocument();
      unmount();
    }
  });

  it('closed drawer chrome still omits Map even when Show would expand', () => {
    render(
      <ConvertResultsDrawer
        open={false}
        onOpenChange={() => undefined}
        tab="console"
        onTabChange={() => undefined}
        height={320}
        onHeightChange={() => undefined}
        {...body}
      />,
    );
    expect(screen.getByTestId('convert-results-drawer-chrome')).toBeInTheDocument();
    expect(screen.queryByTestId('convert-results-tab-map')).not.toBeInTheDocument();
  });

  // UX-2026-11-10-live-decode-drawer-fill — flex height chain for Decoder tab
  it('drawer body flex chain lets Decoder panel fill height', () => {
    render(
      <ConvertResultsDrawer
        open
        onOpenChange={() => undefined}
        tab="decoder"
        onTabChange={() => undefined}
        height={320}
        onHeightChange={() => undefined}
        {...body}
      />,
    );

    const scrollBody = screen.getByTestId('convert-results-drawer-body');
    const bodyClasses = scrollBody.className.split(/\s+/);
    expect(bodyClasses).toEqual(expect.arrayContaining(['flex', 'flex-col']));

    const decoderPanel = screen.getByTestId('convert-results-panel-decoder');
    const panelClasses = decoderPanel.className.split(/\s+/);
    expect(panelClasses).toContain('h-full');
    expect(panelClasses).toContain('min-h-0');
    expect(within(decoderPanel).getByText('decoder-body')).toBeVisible();
  });
});
