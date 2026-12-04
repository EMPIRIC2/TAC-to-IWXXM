/**
 * FileConverterHeader Preferences open paths (page vs dialog).
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FileConverterHeader } from './FileConverterHeader';
import type { FileConverterViewProps } from './FileConverterViewProps';

vi.mock('./fileConverterViewScope', async () => {
  const actual = await vi.importActual<typeof import('./fileConverterViewScope')>(
    './fileConverterViewScope',
  );
  return {
    ...actual,
    shellFrameClass: () => 'max-w-6xl',
    ThemeToggle: () => <div data-testid="theme-toggle" />,
  };
});

function baseProps(
  overrides: Partial<FileConverterViewProps> = {},
): FileConverterViewProps {
  return {
    liveLayout: {
      span: 'normal',
      density: 'detailed',
      wrapXml: true,
      paneWidths: [34, 27, 39],
    },
    inputMode: 'convert',
    isGuest: true,
    isLogoutMenuOpen: false,
    onRequestLogin: vi.fn(),
    setHelpChecklistOpen: vi.fn(),
    setIsLogoutMenuOpen: vi.fn(),
    setIsPreferencesDialogOpen: vi.fn(),
    handleLogoutWithScope: vi.fn(),
    ...overrides,
  } as FileConverterViewProps;
}

describe('FileConverterHeader preferences', () => {
  it('navigates via onOpenPreferences when provided', async () => {
    const user = userEvent.setup();
    const onOpenPreferences = vi.fn();
    render(<FileConverterHeader {...baseProps({ onOpenPreferences })} />);
    await user.click(screen.getByTestId('workbench-open-preferences'));
    expect(onOpenPreferences).toHaveBeenCalledTimes(1);
  });

  it('opens the preferences dialog when onOpenPreferences is absent', async () => {
    const user = userEvent.setup();
    const setIsPreferencesDialogOpen = vi.fn();
    render(
      <FileConverterHeader
        {...baseProps({
          onOpenPreferences: undefined,
          setIsPreferencesDialogOpen,
        })}
      />,
    );
    await user.click(screen.getByTestId('workbench-open-preferences'));
    expect(setIsPreferencesDialogOpen).toHaveBeenCalledWith(true);
  });
});
