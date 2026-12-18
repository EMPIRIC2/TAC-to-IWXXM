/**
 * EV-080 M3 — pure-helper branch fills for remaining <100% modules.
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { SystemSettingsPanel } from '@/app/components/admin/SystemSettingsPanel';

const mockToast = vi.hoisted(() => ({
  error: vi.fn(),
  success: vi.fn(),
  info: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: mockToast,
}));

describe('EV-080 SystemSettings reset without originals', () => {
  it('no-ops reset when load failed and originalSettings is null', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, json: async () => ({}) }),
    );
    const user = userEvent.setup();
    render(<SystemSettingsPanel accessToken="tok" />);
    await waitFor(() => {
      expect(mockToast.error).toHaveBeenCalled();
    });
    await user.click(screen.getByRole('button', { name: /reset/i }));
    expect(mockToast.info).not.toHaveBeenCalled();
  });
});
