/**
 * FileConverterHeader Preferences open paths (page vs dialog).
 * Adapter around ShellBrandBanner for Convert-local embedding.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FileConverterHeader } from './FileConverterHeader';
import type { FileConverterViewProps } from './FileConverterViewProps';
import { ThemeProvider } from './ThemeProvider';

vi.mock('./ThemeToggle', () => ({
  ThemeToggle: () => <div data-testid="theme-toggle" />,
}));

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
    onRequestLogin: vi.fn(),
    onLogout: vi.fn(),
    setHelpChecklistOpen: vi.fn(),
    setIsPreferencesDialogOpen: vi.fn(),
    ...overrides,
  } as FileConverterViewProps;
}

describe('FileConverterHeader preferences', () => {
  it('navigates via onOpenPreferences when provided', async () => {
    const user = userEvent.setup();
    const onOpenPreferences = vi.fn();
    render(
      <ThemeProvider>
        <FileConverterHeader {...baseProps({ onOpenPreferences })} />
      </ThemeProvider>,
    );
    await user.click(screen.getByTestId('workbench-open-preferences'));
    expect(onOpenPreferences).toHaveBeenCalledTimes(1);
  });

  it('opens the preferences dialog when onOpenPreferences is absent', async () => {
    const user = userEvent.setup();
    const setIsPreferencesDialogOpen = vi.fn();
    render(
      <ThemeProvider>
        <FileConverterHeader
          {...baseProps({
            onOpenPreferences: undefined,
            setIsPreferencesDialogOpen,
          })}
        />
      </ThemeProvider>,
    );
    await user.click(screen.getByTestId('workbench-open-preferences'));
    expect(setIsPreferencesDialogOpen).toHaveBeenCalledWith(true);
  });
});
