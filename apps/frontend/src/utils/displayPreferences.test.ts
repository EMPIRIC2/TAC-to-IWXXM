/**
 * Display preferences: defaults, stored values, and the data attributes on
 * `<html>` that the stylesheet reads.
 * [Corpus: ui-style §Themes and display preferences]
 * [Corpus: tech-spec TR-U01 TR-U02 TR-U06 TR-U10] [Corpus: tests]
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  COLOUR_VISION_OPTIONS,
  DISPLAY_COPY,
  DISPLAY_PREFERENCES_EVENT,
  DISPLAY_PREFERENCES_STORAGE_KEY,
  TEXT_SIZE_OPTIONS,
  THEME_IDS,
  THEME_OPTIONS,
  applyDisplayPreferences,
  defaultDisplayPreferences,
  normalizeDisplayPreferences,
  readDisplayPreferences,
  writeDisplayPreferences,
  type DisplayPreferences,
} from './displayPreferences';

const DEFAULTS: DisplayPreferences = {
  colourVision: 'std',
  textSize: 'standard',
  largerReportText: false,
  underlineLinks: true,
  reduceMotion: false,
  showBeta: false,
};

const ALL_CHANGED: DisplayPreferences = {
  colourVision: 'mono',
  textSize: 'extra-large',
  largerReportText: true,
  underlineLinks: false,
  reduceMotion: true,
  showBeta: true,
};

const DATA_ATTRIBUTES = [
  'cv',
  'textSize',
  'reportText',
  'underlineLinks',
  'reduceMotion',
] as const;

function store(value: unknown): void {
  localStorage.setItem(DISPLAY_PREFERENCES_STORAGE_KEY, JSON.stringify(value));
}

function stored(): unknown {
  return JSON.parse(localStorage.getItem(DISPLAY_PREFERENCES_STORAGE_KEY) ?? 'null');
}

describe('displayPreferences', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    for (const name of DATA_ATTRIBUTES) {
      document.documentElement.removeAttribute(`data-${name}`);
    }
  });

  describe('options and copy', () => {
    it('keeps the storage key and the event name', () => {
      expect(DISPLAY_PREFERENCES_STORAGE_KEY).toBe('tac-to-iwxxm.display-preferences');
      expect(DISPLAY_PREFERENCES_EVENT).toBe('tac-display-preferences');
    });

    it('offers Match system and the four themes the stylesheet defines', () => {
      expect(THEME_OPTIONS.map((option) => option.id)).toEqual([
        'system',
        'light',
        'dark',
        'hc',
        'hcd',
      ]);
      expect(THEME_OPTIONS.map((option) => option.label)).toEqual([
        'Match system',
        'Light',
        'Dark',
        'High contrast',
        'High contrast dark',
      ]);
      expect(THEME_IDS).toEqual(['light', 'dark', 'hc', 'hcd']);
    });

    it('offers four colour-vision modes, each with a hint', () => {
      expect(COLOUR_VISION_OPTIONS.map((option) => option.id)).toEqual([
        'std',
        'rg',
        'by',
        'mono',
      ]);
      for (const option of COLOUR_VISION_OPTIONS) {
        expect(option.label, option.id).not.toBe('');
        expect(option.hint, option.id).not.toBe('');
      }
    });

    it('offers four text sizes in rising order', () => {
      expect(TEXT_SIZE_OPTIONS.map((option) => [option.id, option.px])).toEqual([
        ['small', 12.25],
        ['standard', 14],
        ['large', 16],
        ['extra-large', 18],
      ]);
    });

    it('labels each control', () => {
      expect(DISPLAY_COPY.heading).toBe('Appearance and accessibility');
      expect(DISPLAY_COPY.showBeta).toBe('Show Beta features');
      expect(DISPLAY_COPY.betaOn).toBe('On');
      expect(DISPLAY_COPY.betaOff).toBe('Off');
      for (const [key, text] of Object.entries(DISPLAY_COPY)) {
        expect(text, key).not.toBe('');
      }
    });
  });

  describe('defaults', () => {
    it('uses standard colours and text, underlined links, and Beta off', () => {
      expect(defaultDisplayPreferences()).toEqual(DEFAULTS);
    });

    it('returns a new object on each call', () => {
      const first = defaultDisplayPreferences();
      first.showBeta = true;
      expect(defaultDisplayPreferences().showBeta).toBe(false);
    });
  });

  describe('normalizeDisplayPreferences', () => {
    it.each([null, undefined, 'std', 7, true])('gives the defaults for %s', (input) => {
      expect(normalizeDisplayPreferences(input)).toEqual(DEFAULTS);
    });

    it('gives the defaults for an empty object and for an array', () => {
      expect(normalizeDisplayPreferences({})).toEqual(DEFAULTS);
      expect(normalizeDisplayPreferences(['mono'])).toEqual(DEFAULTS);
    });

    it('keeps every valid field', () => {
      expect(normalizeDisplayPreferences(ALL_CHANGED)).toEqual(ALL_CHANGED);
    });

    it.each(COLOUR_VISION_OPTIONS.map((option) => option.id))(
      'accepts colour vision %s',
      (id) => {
        expect(normalizeDisplayPreferences({ colourVision: id }).colourVision).toBe(id);
      },
    );

    it.each(TEXT_SIZE_OPTIONS.map((option) => option.id))(
      'accepts text size %s',
      (id) => {
        expect(normalizeDisplayPreferences({ textSize: id }).textSize).toBe(id);
      },
    );

    it('replaces each bad field with its default and keeps the good fields', () => {
      expect(
        normalizeDisplayPreferences({
          colourVision: 'purple',
          textSize: 16,
          largerReportText: 'true',
          underlineLinks: 0,
          reduceMotion: null,
          showBeta: true,
          extra: 'dropped',
        }),
      ).toEqual({ ...DEFAULTS, showBeta: true });
      expect(
        normalizeDisplayPreferences({ colourVision: 'rg', underlineLinks: 'no' }),
      ).toEqual({ ...DEFAULTS, colourVision: 'rg' });
    });
  });

  describe('readDisplayPreferences', () => {
    it('gives the defaults when storage is empty', () => {
      expect(readDisplayPreferences()).toEqual(DEFAULTS);
    });

    it('reads stored preferences and fills missing fields', () => {
      store({ showBeta: true });
      expect(readDisplayPreferences()).toEqual({ ...DEFAULTS, showBeta: true });
      store(ALL_CHANGED);
      expect(readDisplayPreferences()).toEqual(ALL_CHANGED);
    });

    it('gives the defaults for stored JSON that does not parse', () => {
      localStorage.setItem(DISPLAY_PREFERENCES_STORAGE_KEY, '{"showBeta":');
      expect(readDisplayPreferences()).toEqual(DEFAULTS);
    });

    it('gives the defaults for stored JSON that is not an object', () => {
      store('mono');
      expect(readDisplayPreferences()).toEqual(DEFAULTS);
    });

    it('gives the defaults when storage throws', () => {
      store(ALL_CHANGED);
      vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
        throw new Error('storage is off');
      });
      expect(readDisplayPreferences()).toEqual(DEFAULTS);
    });
  });

  describe('applyDisplayPreferences', () => {
    it('writes the default data attributes on <html>', () => {
      applyDisplayPreferences(DEFAULTS);
      const { dataset } = document.documentElement;
      expect(dataset.cv).toBe('std');
      expect(dataset.textSize).toBe('standard');
      expect(dataset.reportText).toBe('standard');
      expect(dataset.underlineLinks).toBe('true');
      expect(dataset.reduceMotion).toBe('false');
    });

    it('writes each changed preference as a data attribute', () => {
      applyDisplayPreferences(ALL_CHANGED);
      const html = document.documentElement;
      expect(html.getAttribute('data-cv')).toBe('mono');
      expect(html.getAttribute('data-text-size')).toBe('extra-large');
      expect(html.getAttribute('data-report-text')).toBe('large');
      expect(html.getAttribute('data-underline-links')).toBe('false');
      expect(html.getAttribute('data-reduce-motion')).toBe('true');
    });

    it('does not write the Beta preference to <html>', () => {
      applyDisplayPreferences(ALL_CHANGED);
      expect(Object.keys(document.documentElement.dataset).sort()).toEqual(
        [...DATA_ATTRIBUTES].sort(),
      );
    });
  });

  describe('writeDisplayPreferences', () => {
    it('stores the change, keeps the other fields, and returns the result', () => {
      store({ colourVision: 'by' });
      const next = writeDisplayPreferences({ showBeta: true });
      expect(next).toEqual({ ...DEFAULTS, colourVision: 'by', showBeta: true });
      expect(stored()).toEqual(next);
      expect(readDisplayPreferences()).toEqual(next);
    });

    it('sends the change event with the new preferences', () => {
      const seen: unknown[] = [];
      const listener = (event: Event) => seen.push((event as CustomEvent).detail);
      window.addEventListener(DISPLAY_PREFERENCES_EVENT, listener);
      const next = writeDisplayPreferences({ textSize: 'large' });
      window.removeEventListener(DISPLAY_PREFERENCES_EVENT, listener);
      expect(seen).toEqual([{ ...DEFAULTS, textSize: 'large' }]);
      expect(seen[0]).toBe(next);
    });

    it('drops a bad value in the patch', () => {
      const next = writeDisplayPreferences({
        textSize: 'huge',
      } as unknown as Partial<DisplayPreferences>);
      expect(next).toEqual(DEFAULTS);
      expect(stored()).toEqual(DEFAULTS);
    });

    it('still returns and announces the change when storage throws', () => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('storage is full');
      });
      const listener = vi.fn();
      window.addEventListener(DISPLAY_PREFERENCES_EVENT, listener);
      const next = writeDisplayPreferences({ reduceMotion: true });
      window.removeEventListener(DISPLAY_PREFERENCES_EVENT, listener);
      expect(next).toEqual({ ...DEFAULTS, reduceMotion: true });
      expect(listener).toHaveBeenCalledOnce();
      expect(localStorage.getItem(DISPLAY_PREFERENCES_STORAGE_KEY)).toBeNull();
    });
  });
});
