import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { signOutWithScope } from './logout';

const signOut = vi.fn();

vi.mock('./client', () => ({
  getSupabaseClient: () => ({ auth: { signOut } }),
}));

describe('signOutWithScope', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('returns true on successful sign out', async () => {
    signOut.mockResolvedValue({ error: null });

    const result = await signOutWithScope('global');

    expect(result).toBe(true);
    expect(signOut).toHaveBeenCalledWith({ scope: 'global' });
  });

  it('returns false on auth error', async () => {
    signOut.mockResolvedValue({ error: { message: 'Unauthorized' } });

    await expect(signOutWithScope('others')).resolves.toBe(false);
  });

  it('returns false when signOut throws', async () => {
    signOut.mockRejectedValue(new Error('Network error'));

    await expect(signOutWithScope('local')).resolves.toBe(false);
  });
});
