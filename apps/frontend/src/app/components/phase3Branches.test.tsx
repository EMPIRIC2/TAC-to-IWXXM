/**
 * Remaining branches of the phase 3 pages and hooks: storage events, empty
 * replies, dialog Escape, deselecting a text size, and a standard with no
 * recorded access. [Corpus: tests TC-UIR3-003 TC-UIR3-004 TC-UIR3-005]
 */
import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useAppPreferences } from '@/hooks/useAppPreferences';
import * as api from '@/utils/api';
import { APP_PREFERENCES_EVENT, defaultAppPreferences } from '@/utils/appPreferences';
import {
  accountCopyIsNewer,
  appearanceAnswer,
  defaultDraft,
} from '@/utils/preferencesDraft';
import * as hits from '@/utils/ruleHits';
import { fromIssueCatalog } from '@/utils/rulesCatalogModel';
import { AccessibilitySection } from './PreferencesSections';
import { DataSection } from './ProfileData';
import { RuleRowItem } from './RuleRowItem';
import { RulesCatalogPage } from './RulesCatalogPage';

vi.mock('next-themes', () => ({
  useTheme: () => ({ theme: 'system', setTheme: vi.fn() }),
}));

describe('phase 3 branches', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('follows app preferences changes', () => {
    const { result, unmount } = renderHook(() => useAppPreferences());
    localStorage.setItem(
      'tac-to-iwxxm.app-preferences',
      JSON.stringify({ showLocalTime: false }),
    );
    act(() => {
      window.dispatchEvent(new CustomEvent(APP_PREFERENCES_EVENT));
    });
    expect(result.current.showLocalTime).toBe(false);
    unmount();
    expect(defaultAppPreferences().showLocalTime).toBe(true);
  });

  it('covers small model branches', () => {
    expect(accountCopyIsNewer(5)).toBe(false);
    expect(appearanceAnswer('bogus' as never)).toBe('Theme: .');
  });

  it('keeps the text size when the selected size is pressed again', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <AccessibilitySection
        draft={defaultDraft()}
        onChange={onChange}
        open="x"
        onToggle={vi.fn()}
      />,
    );
    await user.click(screen.getByTestId('pref-text-size-standard'));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('closes Profile data dialogs with Escape', async () => {
    const user = userEvent.setup();
    render(
      <DataSection
        open
        onToggle={vi.fn()}
        accessToken="tok"
        onAccountDeleted={vi.fn()}
        onCleared={vi.fn()}
      />,
    );
    await user.click(screen.getByTestId('profile-clear'));
    expect(await screen.findByTestId('profile-clear-dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByTestId('profile-clear-dialog')).toBeNull(),
    );
    await user.click(screen.getByTestId('profile-delete-account'));
    expect(await screen.findByTestId('profile-delete-dialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByTestId('profile-delete-dialog')).toBeNull(),
    );
  });

  it('shows a standard without a recorded access', () => {
    const row = fromIssueCatalog(
      {
        code: 'X',
        severity: 'error',
        message_template: 'X.',
        source_name: 'WMO No. 306',
      },
      0,
    );
    render(
      <RuleRowItem
        row={row}
        open
        onToggle={vi.fn()}
        hits={0}
        highlighted={false}
        onNavigate={vi.fn()}
      />,
    );
    const detail = screen.getByTestId('lint-validation-catalog-detail');
    expect(within(detail).getByText('WMO No. 306')).toBeInTheDocument();
    expect(detail).not.toHaveTextContent('(free to read)');
    expect(detail).not.toHaveTextContent('(paid)');
  });

  it('copes with an issue catalog reply without issues', async () => {
    vi.spyOn(api, 'fetchLintIssueCatalog').mockResolvedValue({} as never);
    vi.spyOn(hits, 'loadRuleHits').mockResolvedValue({});
    render(<RulesCatalogPage onNavigate={vi.fn()} />);
    expect(await screen.findAllByText('None match these filters.')).toHaveLength(3);
  });
});
