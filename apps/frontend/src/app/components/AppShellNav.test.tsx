import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppShellNav, SHELL_NAV_LABELS, SHELL_NAV_TABS } from './AppShellNav';

describe('AppShellNav', () => {
  it('renders Convert, History, catalogs, Code names, Glossary, then beta Live map + Station health rightmost', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(<AppShellNav activeView="converter" onNavigate={onNavigate} />);

    expect(SHELL_NAV_TABS).toEqual([
      'converter',
      'history',
      'catalog',
      'dictionary',
      'glossary',
      'visuals',
      'stations',
    ]);
    expect(
      within(screen.getByTestId('app-shell-nav'))
        .getAllByRole('tab')
        .map((el) => el.getAttribute('data-testid')),
    ).toEqual(SHELL_NAV_TABS.map((view) => `shell-nav-${view}`));

    expect(screen.getByTestId('shell-nav-converter')).toHaveTextContent(
      SHELL_NAV_LABELS.converter,
    );
    expect(screen.getByTestId('shell-nav-visuals')).toHaveTextContent(
      SHELL_NAV_LABELS.visuals,
    );
    expect(screen.getByTestId('shell-nav-history')).toHaveTextContent(
      SHELL_NAV_LABELS.history,
    );
    expect(screen.getByTestId('shell-nav-catalog')).toHaveTextContent(
      SHELL_NAV_LABELS.catalog,
    );
    expect(screen.getByTestId('shell-nav-dictionary')).toHaveTextContent(
      SHELL_NAV_LABELS.dictionary,
    );
    expect(screen.getByTestId('shell-nav-glossary')).toHaveTextContent(
      SHELL_NAV_LABELS.glossary,
    );
    expect(screen.queryByTestId('shell-nav-preferences')).not.toBeInTheDocument();
    expect(screen.getByTestId('shell-nav-stations')).toHaveTextContent(
      SHELL_NAV_LABELS.stations,
    );
    expect(
      within(screen.getByTestId('shell-nav-visuals')).getByTestId('beta-badge'),
    ).toHaveTextContent('Beta');
    expect(
      within(screen.getByTestId('shell-nav-stations')).getByTestId('beta-badge'),
    ).toHaveTextContent('Beta');
    expect(
      within(screen.getByTestId('shell-nav-converter')).queryByTestId('beta-badge'),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId('shell-nav-dissemination-ops')).not.toBeInTheDocument();
    expect(screen.queryByTestId('shell-nav-profiles')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('shell-nav-visuals'));
    expect(onNavigate).toHaveBeenCalledWith('visuals');
    await user.click(screen.getByTestId('shell-nav-catalog'));
    expect(onNavigate).toHaveBeenCalledWith('catalog');
    await user.click(screen.getByTestId('shell-nav-dictionary'));
    expect(onNavigate).toHaveBeenCalledWith('dictionary');
    await user.click(screen.getByTestId('shell-nav-glossary'));
    expect(onNavigate).toHaveBeenCalledWith('glossary');
    await user.click(screen.getByTestId('shell-nav-stations'));
    expect(onNavigate).toHaveBeenCalledWith('stations');
  });

  it('follows a tighter Convert layout in this browser', () => {
    window.localStorage.setItem(
      'tac-to-iwxxm.live-convert.layout',
      JSON.stringify({
        density: 'detailed',
        wrapXml: true,
        paneWidths: [34, 27, 39],
        span: 'tight',
      }),
    );
    render(<AppShellNav activeView="converter" onNavigate={() => undefined} />);
    expect(screen.getByTestId('app-shell-nav').firstElementChild).toHaveClass(
      'max-w-6xl',
    );
    window.localStorage.clear();
  });

  it('marks the active tab as selected and none when Preferences is active', () => {
    const { rerender } = render(
      <AppShellNav activeView="catalog" onNavigate={() => undefined} />,
    );
    expect(screen.getByTestId('shell-nav-catalog')).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByTestId('shell-nav-converter')).toHaveAttribute(
      'aria-selected',
      'false',
    );
    rerender(<AppShellNav activeView="preferences" onNavigate={() => undefined} />);
    expect(screen.getByTestId('shell-nav-converter')).toHaveAttribute(
      'aria-selected',
      'false',
    );
    expect(screen.getByTestId('shell-nav-catalog')).toHaveAttribute(
      'aria-selected',
      'false',
    );
    expect(screen.queryByTestId('shell-nav-preferences')).not.toBeInTheDocument();
  });

  it('gives every tab a link to its own URL', () => {
    render(<AppShellNav activeView="converter" onNavigate={vi.fn()} />);
    const hrefs = Object.fromEntries(
      SHELL_NAV_TABS.map((view) => [
        view,
        screen.getByTestId(`shell-nav-${view}`).getAttribute('href'),
      ]),
    );
    expect(hrefs).toEqual({
      converter: '/',
      history: '/history',
      catalog: '/rule-catalogs',
      dictionary: '/code-names',
      glossary: '/glossary',
      visuals: '/live-map',
      stations: '/station-health',
    });
    for (const view of SHELL_NAV_TABS) {
      expect(screen.getByTestId(`shell-nav-${view}`).tagName).toBe('A');
    }
  });

  it('handles a plain click in the app and cancels the page load', () => {
    const onNavigate = vi.fn();
    render(<AppShellNav activeView="converter" onNavigate={onNavigate} />);
    const notCancelled = fireEvent.click(screen.getByTestId('shell-nav-glossary'));
    expect(notCancelled).toBe(false);
    expect(onNavigate).toHaveBeenCalledWith('glossary');
  });

  it.each(['metaKey', 'ctrlKey', 'shiftKey', 'altKey'] as const)(
    'leaves a %s click to the browser (new tab or window)',
    (modifier) => {
      const onNavigate = vi.fn();
      render(<AppShellNav activeView="converter" onNavigate={onNavigate} />);
      const link = screen.getByTestId('shell-nav-glossary');
      // jsdom does not navigate; stop its "not implemented" noise after the handler ran.
      link.addEventListener('click', (event) => event.preventDefault());
      fireEvent.click(link, { [modifier]: true });
      expect(onNavigate).not.toHaveBeenCalled();
    },
  );
});
