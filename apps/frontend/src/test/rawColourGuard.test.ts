/**
 * Raw-colour guard for the app shell and the shared controls.
 *
 * These files must take every colour from the tokens in `styles/theme.css`,
 * so that the theme and the colour-vision mode change them. A Tailwind
 * palette class, a hex literal, or an `rgb()` / `hsl()` literal fails here.
 * [Corpus: tech-spec TR-U01] [Corpus: ui-style §Colour tokens]
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

/**
 * Stryker runs tests from `.stryker-tmp/sandbox-*`, where source files carry
 * mutant instrumentation. The guard must read the files people edit, so a
 * sandbox working directory maps back to the package root.
 */
function packageRootFromCwd(cwd: string): string {
  return cwd.replace(/[\\/]\.stryker-tmp[\\/]sandbox-[^\\/]+[\\/]?$/, '');
}

const SRC_ROOT = resolve(packageRootFromCwd(process.cwd()), 'src');
const COMPONENTS_DIR = join(SRC_ROOT, 'app', 'components');
const UI_DIR = join(COMPONENTS_DIR, 'ui');

const SHELL_COMPONENTS = [
  'AppShell',
  'SideNav',
  'SideNavTools',
  'ShellLink',
  'PlaceholderPage',
  'OperatorFooter',
  'ThemeToggle',
  'ThemeProvider',
  'PreferencesPage',
  'BetaBadge',
  'TermsConsentGate',
  // UI redesign phase 3: settings and reference pages.
  'ConsentBanner',
  'HelpPage',
  'PrivacyPage',
  'PrivacyParts',
  'ProfilePage',
  'ProfileAccount',
  'ProfileData',
  'PreferencesSections',
  'PreferencesPreview',
  'PreferencesData',
  'RulesCatalogPage',
  'RuleRowItem',
  'CodeNameDictionaryPage',
  'page/PageParts',
  'page/ConfirmDialog',
  'auth/AuthFrame',
  'auth/Login',
  'auth/Register',
  'auth/PasswordReset',
];

/** Page folders that use theme roles only (phase 2: Convert, Results, History). */
const PAGE_DIRS = ['convert', 'results', 'history', 'workpages'];

const PALETTE =
  'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose';
const COLOUR_UTILITIES =
  'bg|text|border|outline|ring|ring-offset|divide|decoration|placeholder|caret|accent|fill|stroke|shadow|from|via|to';

const RAW_COLOUR_PATTERNS: RegExp[] = [
  // Tailwind palette class: `text-gray-600`, `dark:border-amber-600/40`.
  new RegExp(`[a-z]-(?:${PALETTE})-\\d+\\b(?:/\\d+)?`, 'g'),
  // `bg-white`, `text-black`.
  new RegExp(`\\b(?:${COLOUR_UTILITIES})-(?:white|black)\\b(?:/\\d+)?`, 'g'),
  // Hex literal: `#fff`, `#1a2b3c`.
  /(?<![&\w])#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g,
  // Colour function literal.
  /\b(?:rgba?|hsla?)\(/g,
];

/**
 * A CSS attribute selector that matches a colour a library writes inline,
 * such as `[stroke='#ccc']` on a Recharts grid line. It selects the library
 * default so that a token can replace it; it does not paint that colour.
 */
const LIBRARY_COLOUR_SELECTOR = /\[(?:stroke|fill)='#[0-9a-fA-F]{3,8}'\]/g;

interface RawColour {
  line: number;
  match: string;
}

/** List every raw colour in the text with its 1-based line number. */
function rawColours(text: string): RawColour[] {
  return text.split(/\r?\n/).flatMap((rawLine, index) => {
    const lineText = rawLine.replace(LIBRARY_COLOUR_SELECTOR, '[]');
    return RAW_COLOUR_PATTERNS.flatMap((pattern) =>
      [...lineText.matchAll(pattern)].map((found) => ({
        line: index + 1,
        // Show the whole class or literal so the report names what to replace.
        match: wholeToken(lineText, found.index, found[0].length),
      })),
    );
  });
}

/** Widen a match to the class or literal around it. */
function wholeToken(lineText: string, start: number, length: number): string {
  const isTokenChar = (char: string | undefined) =>
    char !== undefined && /[\w:/#-]/.test(char);
  let from = start;
  while (isTokenChar(lineText[from - 1])) from -= 1;
  let to = start + length;
  while (isTokenChar(lineText[to])) to += 1;
  return lineText.slice(from, to);
}

function guardedFiles(): string[] {
  const ui = readdirSync(UI_DIR)
    .filter((name) => /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name))
    .map((name) => join(UI_DIR, name));
  const pages = PAGE_DIRS.flatMap((dir) =>
    readdirSync(join(COMPONENTS_DIR, dir))
      .filter((name) => /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name))
      .map((name) => join(COMPONENTS_DIR, dir, name)),
  );
  return [
    ...SHELL_COMPONENTS.map((name) => join(COMPONENTS_DIR, `${name}.tsx`)),
    ...ui,
    ...pages,
    join(SRC_ROOT, 'styles', 'shell.css'),
    join(SRC_ROOT, 'styles', 'workpages.css'),
    join(SRC_ROOT, 'styles', 'settings-pages.css'),
  ];
}

describe('raw colour guard', () => {
  it('maps a Stryker sandbox working directory back to the package root', () => {
    expect(packageRootFromCwd('/repo/apps/frontend')).toBe('/repo/apps/frontend');
    expect(packageRootFromCwd('/repo/apps/frontend/.stryker-tmp/sandbox-123')).toBe(
      '/repo/apps/frontend',
    );
  });

  it('reads the shell files, the shared controls, and the shell stylesheet', () => {
    const files = guardedFiles().map((file) => relative(SRC_ROOT, file));
    expect(files).toContain(join('app', 'components', 'SideNav.tsx'));
    expect(files).toContain(join('app', 'components', 'ui', 'button.tsx'));
    expect(files).toContain(join('styles', 'shell.css'));
    expect(files.some((file) => /\.test\.tsx?$/.test(file))).toBe(false);
    expect(files.length).toBeGreaterThan(SHELL_COMPONENTS.length + 1);
  });

  it.each([
    ['className="text-gray-600"', 'text-gray-600'],
    ['dark:hover:border-amber-600/40', 'dark:hover:border-amber-600/40'],
    ['class="ring-offset-slate-50 p-2"', 'ring-offset-slate-50'],
    ['<div className="bg-white">', 'bg-white'],
    ['hover:text-black/80', 'hover:text-black/80'],
    ['color: #fff;', '#fff'],
    ["stroke='#1A2b3C'", '#1A2b3C'],
    ['background: rgb(0 0 0 / 50%);', 'rgb(0'],
    ['background: rgba(0, 0, 0, 0.5);', 'rgba(0'],
    ['color: hsl(210 40% 96%);', 'hsl(210'],
    ["[&_line[stroke='#ccc']]:stroke-border text-slate-200", 'text-slate-200'],
  ])('catches the raw colour in %s', (text, match) => {
    expect(rawColours(`clean line\n${text}`)).toEqual([{ line: 2, match }]);
  });

  it.each([
    'className="border-border bg-card text-muted-foreground"',
    'className="text-secondary-text hover:bg-primary/90 bg-overlay"',
    'color: var(--foreground); border-color: var(--rule);',
    'href="#sidenav" aria-controls="sidenav" &#160; #feedback',
    'className="whitespace-nowrap text-red size-4 blue-ish"',
    "[&_.recharts-dot[stroke='#fff']]:stroke-transparent [&_[fill='#cccccc']]:fill-muted",
    '',
  ])('passes token colours in %s', (text) => {
    expect(rawColours(text)).toEqual([]);
  });

  it('finds no raw colour in the shell and shared-control files', () => {
    const offenders = guardedFiles().flatMap((file) =>
      rawColours(readFileSync(file, 'utf8')).map(
        (found) => `${relative(SRC_ROOT, file)}:${found.line} ${found.match}`,
      ),
    );
    expect(offenders).toEqual([]);
  });
});
