import { afterEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PreferencesPage } from './PreferencesPage';
import {
  LIVE_WORKBENCH_PREFS_KEY,
  readLiveWorkbenchPreferences,
} from '@/utils/liveWorkbenchPreferences';

describe('PreferencesPage live workbench', () => {
  afterEach(() => localStorage.removeItem(LIVE_WORKBENCH_PREFS_KEY));

  it('S: shows controls', () => {
    render(<PreferencesPage />);
    expect(screen.getByTestId('preferences-live-workbench')).toBeInTheDocument();
    expect(screen.getByTestId('live-validation-toggle')).toBeChecked();
    expect(screen.getByTestId('live-iwxxm-toggle')).toBeChecked();
  });

  it('M update: Live validation off forces Live IWXXM off', async () => {
    const user = userEvent.setup();
    render(<PreferencesPage />);
    await user.click(screen.getByTestId('live-validation-toggle'));
    expect(readLiveWorkbenchPreferences()).toEqual({
      liveValidation: false,
      liveIwxxm: false,
    });
    expect(screen.getByTestId('live-iwxxm-toggle')).toBeDisabled();
  });

  it('M update: toggles Live IWXXM while validation stays on', async () => {
    const user = userEvent.setup();
    render(<PreferencesPage />);
    await user.click(screen.getByTestId('live-iwxxm-toggle'));
    expect(readLiveWorkbenchPreferences()).toEqual({
      liveValidation: true,
      liveIwxxm: false,
    });
  });
});
