import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { useAppRoute } from './useAppRoute';

function goBack(to: string) {
  act(() => {
    window.history.replaceState({}, '', to);
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
}

describe('useAppRoute', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/');
  });

  it('reads the first view from the URL and sets the page title', () => {
    window.history.replaceState({}, '', '/station-health?station=TTPP');
    const { result } = renderHook(() => useAppRoute());
    expect(result.current[0]).toBe('stations');
    expect(document.title).toMatch(/^Station health/);
  });

  it('shows notFound for an unknown URL and does not rewrite the address', () => {
    window.history.replaceState({}, '', '/no-such-page');
    const { result } = renderHook(() => useAppRoute());
    expect(result.current[0]).toBe('notFound');
    expect(window.location.pathname).toBe('/no-such-page');
    expect(document.title).toMatch(/^Page not found/);
  });

  it('pushes one history entry per navigation and updates the title', () => {
    const { result } = renderHook(() => useAppRoute());
    const before = window.history.length;
    act(() => result.current[1]('glossary'));
    expect(result.current[0]).toBe('glossary');
    expect(window.location.pathname).toBe('/glossary');
    expect(document.title).toMatch(/^Glossary/);
    expect(window.history.length).toBe(before + 1);
  });

  it('does not push when the view is already at its URL', () => {
    window.history.replaceState({}, '', '/station-health/?station=TTPP');
    const { result } = renderHook(() => useAppRoute());
    const before = window.history.length;
    act(() => result.current[1]('stations'));
    expect(window.history.length).toBe(before);
    expect(window.location.search).toBe('?station=TTPP');
  });

  it('drops the old query on navigation and writes a requested query', () => {
    window.history.replaceState({}, '', '/station-health?station=TTPP');
    const { result } = renderHook(() => useAppRoute());
    act(() => result.current[1]('visuals', '?station=MZBZ'));
    expect(`${window.location.pathname}${window.location.search}`).toBe(
      '/live-map?station=MZBZ',
    );
    act(() => result.current[1]('history'));
    expect(`${window.location.pathname}${window.location.search}`).toBe('/history');
  });

  it('keeps the URL for views without their own path', () => {
    window.history.replaceState({}, '', '/register');
    const { result } = renderHook(() => useAppRoute());
    act(() => result.current[1]('verify'));
    expect(result.current[0]).toBe('verify');
    expect(window.location.pathname).toBe('/register');
  });

  it('follows Back and Forward', () => {
    const { result } = renderHook(() => useAppRoute());
    act(() => result.current[1]('catalog'));
    goBack('/');
    expect(result.current[0]).toBe('converter');
    goBack('/rule-catalogs');
    expect(result.current[0]).toBe('catalog');
    goBack('/gone');
    expect(result.current[0]).toBe('notFound');
  });

  it('replaces the auth callback entry so Back cannot replay the link', () => {
    window.history.replaceState({}, '', '/auth/confirm?token_hash=abc&type=email');
    const { result } = renderHook(() => useAppRoute());
    expect(result.current[0]).toBe('callback');
    const before = window.history.length;
    act(() => result.current[1]('converter'));
    expect(window.history.length).toBe(before);
    expect(`${window.location.pathname}${window.location.search}`).toBe('/');
  });

  it('stops listening after unmount', () => {
    const { result, unmount } = renderHook(() => useAppRoute());
    unmount();
    goBack('/history');
    expect(result.current[0]).toBe('converter');
  });
});
