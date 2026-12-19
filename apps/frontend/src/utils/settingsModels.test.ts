/**
 * Rule catalogs and Code names models, page copy, and the phase 3 copy
 * catalog. [Corpus: fr FR-044 FR-098 FR-100 FR-101] [Corpus: ui-style]
 */
import { describe, expect, it } from 'vitest';

import { defaultAppPreferences } from './appPreferences';
import {
  codeGroupHint,
  codeStatus,
  emptyGroupText,
  groupCodes,
  groupOf,
  toCodeRow,
} from './codeNamesModel';
import { defaultDisplayPreferences } from './displayPreferences';
import { HELP_SECTIONS, helpLineText } from './helpPageCopy';
import { findInternalDocRefs } from './internalDocRefGuard';
import { collectPhase3Copy } from './operatorVisibleCopy.part4';
import { privacyVerdict, recordLine } from './privacyPageCopy';
import {
  betaSummary,
  preferencesSummary,
  privacySummary,
  setupItems,
} from './profilePageCopy';
import {
  accessOf,
  defaultRuleFilters,
  firstSentence,
  fromIssueCatalog,
  fromRuleCatalog,
  groupHint,
  groupRules,
  hitsText,
  levelOf,
  plainMessage,
  ruleMatches,
  type RuleRow,
} from './rulesCatalogModel';

const row = (patch: Partial<RuleRow>): RuleRow => ({
  code: 'X',
  level: 'error',
  title: 't',
  description: 'd',
  family: 'lint',
  product: null,
  access: 'Open',
  sourceName: null,
  sourceUrl: null,
  pass: null,
  passWhy: null,
  fail: null,
  failWhy: null,
  order: 0,
  ...patch,
});

describe('rule catalogs model', () => {
  it('maps levels and access', () => {
    expect(levelOf('ERROR')).toBe('error');
    expect(levelOf('warning')).toBe('warning');
    expect(levelOf(null)).toBe('info');
    expect(levelOf('fatal')).toBe('info');
    expect(accessOf('paywall')).toBe('Paywall');
    expect(accessOf('public')).toBe('Open');
    expect(accessOf('captcha')).toBe('Open');
    expect(accessOf(' ')).toBeNull();
    expect(accessOf(undefined)).toBeNull();
  });

  it('turns templates into plain sentences', () => {
    expect(plainMessage('{product!r} places AUTO outside ({slot}) the slot.')).toBe(
      'Places AUTO outside the slot.',
    );
    expect(
      plainMessage('Product {product!r} is not supported. Use one of: {expected}.'),
    ).toBe('Product is not supported. Use one of.');
    expect(firstSentence('First part. Second part.')).toBe('First part');
    expect(firstSentence('No full stop')).toBe('No full stop');
  });

  it('maps an issue catalog row with examples and the standard', () => {
    const mapped = fromIssueCatalog(
      {
        code: 'AIRPORT_ICAO',
        severity: 'error',
        message_template: 'Station not found. Check the indicator.',
        family: 'iwxxm',
        product: 'METAR',
        source_access: 'paywall',
        source_name: 'ICAO Annex 3',
        source_url: 'https://store.icao.int/',
        example_pass: 'METAR TTPP …',
        example_pass_why: 'Known',
        example_fail: 'METAR ZZZZ …',
        example_fail_why: 'Unknown',
      },
      3,
    );
    expect(mapped).toMatchObject({
      code: 'AIRPORT_ICAO',
      title: 'Station not found',
      family: 'iwxxm',
      access: 'Paywall',
      sourceName: 'ICAO Annex 3',
      pass: 'METAR TTPP …',
      order: 3,
    });
    expect(fromIssueCatalog({ code: 'Y', source_id: 'wmo-306' }, 0)).toMatchObject({
      family: 'lint',
      title: 'Y',
      sourceName: 'wmo-306',
      pass: null,
    });
  });

  it('maps a rule catalog item', () => {
    expect(
      fromRuleCatalog(
        {
          id: 'au_bom',
          title: 'au_bom',
          summary: 'Profile for BOM. More.',
          source_attribution: 'BOM - x',
          conform_note: 'Note.',
        },
        'conversion',
        1,
      ),
    ).toMatchObject({
      code: 'au_bom',
      title: 'Profile for BOM',
      description: 'Profile for BOM. More. Note.',
      sourceName: 'BOM',
      level: 'info',
    });
    expect(fromRuleCatalog({ id: 'z' }, 'decoding', 0)).toMatchObject({
      title: 'z',
      description: 'z',
      sourceName: null,
    });
  });

  it('filters by product, family, access and query, and sorts', () => {
    const rows = [
      row({ code: 'B', product: 'TAF', order: 0 }),
      row({
        code: 'A',
        level: 'warning',
        family: 'iwxxm',
        access: 'Paywall',
        order: 2,
      }),
      row({ code: 'C', level: 'info', description: 'cloud height', order: 1 }),
    ];
    const f = defaultRuleFilters();
    expect(ruleMatches(rows[0]!, { ...f, product: 'METAR' })).toBe(false);
    expect(ruleMatches(rows[1]!, { ...f, product: 'METAR' })).toBe(true);
    expect(ruleMatches(rows[1]!, { ...f, family: 'lint' })).toBe(false);
    expect(ruleMatches(rows[0]!, { ...f, access: 'Paywall' })).toBe(false);
    expect(ruleMatches(rows[2]!, { ...f, query: 'CLOUD' })).toBe(true);
    expect(ruleMatches(rows[2]!, { ...f, query: '<script>' })).toBe(false);
    const byCode = groupRules([...rows, row({ code: 'AA', order: 5 })], f);
    expect(byCode.error.map((r) => r.code)).toEqual(['AA', 'B']);
    expect(
      groupRules([...rows, row({ code: 'AA', order: 5 })], {
        ...f,
        sort: 'Level',
      }).error.map((r) => r.code),
    ).toEqual(['B', 'AA']);
    expect(byCode.warning).toHaveLength(1);
    expect(byCode.info).toHaveLength(1);
  });

  it('writes hints and hit sentences', () => {
    expect(groupHint('error', 0)).toBe('None match these filters.');
    expect(groupHint('error', 1)).toBe('1 rule. Each one blocks conversion.');
    expect(groupHint('info', 3)).toBe('3 rules. For information only.');
    expect(hitsText(0)).toBe('None have hit this rule');
    expect(hitsText(1)).toBe('1 report hit this rule');
    expect(hitsText(7)).toBe('7 reports hit this rule');
  });
});

describe('code names model', () => {
  const rows = [
    toCodeRow({
      code: 'CB',
      meaning: 'cumulonimbus',
      products: ['METAR', 'SIGMET'],
      wmo_amendment: 'WMO No. 306',
    }),
    toCodeRow({ code: 'AUTO' }),
    toCodeRow({ code: 'TS', meaning: 'thunderstorm', products: ['METAR'] }),
    toCodeRow({ code: '+FC', meaning: 'funnel', products: ['METAR'] }),
  ];

  it('groups by first letter', () => {
    expect(groupOf('abv')).toBe('af');
    expect(groupOf('MOD')).toBe('gm');
    expect(groupOf('SEV')).toBe('ns');
    expect(groupOf('WS')).toBe('tz');
    expect(groupOf('+FC')).toBe('af');
    expect(rows[1]).toEqual({ code: 'AUTO', meaning: '', products: [], definedIn: '' });
  });

  it('filters by chip and search', () => {
    const all = groupCodes(rows, 'All', '');
    expect(all.af.map((r) => r.code)).toEqual(['+FC', 'AUTO', 'CB']);
    expect(groupCodes(rows, 'SIGMET', '').af.map((r) => r.code)).toEqual(['CB']);
    expect(groupCodes(rows, 'All', 'thunder').tz.map((r) => r.code)).toEqual(['TS']);
    expect(groupCodes(rows, 'All', 'cb').af.map((r) => r.code)).toEqual(['CB']);
  });

  it('writes hints, empty lines and status', () => {
    expect(codeGroupHint(1, 'All')).toBe('1 code.');
    expect(codeGroupHint(6, 'SIGMET')).toBe('6 codes used in SIGMET.');
    expect(emptyGroupText('All', '')).toBe('No codes in this range.');
    expect(emptyGroupText('TAF', '')).toBe('No codes in this range are used in TAF.');
    expect(emptyGroupText('TAF', 'x')).toBe(
      'No codes in this range match your search.',
    );
    expect(codeStatus(69, 69, 'All', 'A to F')).toBe('69 code names · showing A to F');
    expect(codeStatus(69, 4, 'All', null)).toBe('4 of 69 code names');
    expect(codeStatus(69, 12, 'TAF', null)).toBe('12 codes used in TAF');
  });
});

describe('page copy', () => {
  it('renders help lines as plain text', () => {
    expect(
      helpLineText([
        { bold: 'Errors' },
        ' block. ',
        { mono: '=' },
        { link: 'catalog', text: 'Rules' },
      ]),
    ).toBe('Errors block. =Rules');
    expect(HELP_SECTIONS.map((section) => section.id)).toEqual([
      'quick-path',
      'paste-tac',
      'product-pick',
      'notes',
      'sending',
      'beta',
    ]);
  });

  it('writes the privacy verdict and record line', () => {
    expect(privacyVerdict(true, true, null).head).toBe(
      'Usage analytics and error reports are on',
    );
    expect(privacyVerdict(true, false, null).head).toBe('Usage analytics is on');
    expect(privacyVerdict(false, true, null)).toMatchObject({
      head: 'Error reports are on',
      anyOn: true,
    });
    expect(privacyVerdict(false, false, null)).toMatchObject({
      head: 'Analytics is off',
      anyOn: false,
    });
    expect(privacyVerdict(false, false, { events: 1, reports: 1 }).sub).toBe(
      'Both are now off. 1 usage event and 1 error report were deleted.',
    );
    expect(privacyVerdict(false, false, { events: 2, reports: 0 }).sub).toBe(
      'Both are now off. 2 usage events and 0 error reports were deleted.',
    );
    expect(recordLine(null)).toMatch(/not chosen/);
    expect(recordLine({ analytics: true, errorReports: true })).toMatch(
      /and error reports/,
    );
    expect(recordLine({ analytics: true, errorReports: false })).toMatch(
      /analytics only/,
    );
    expect(recordLine({ analytics: false, errorReports: true })).toMatch(
      /error reports only/,
    );
    expect(recordLine({ analytics: false, errorReports: false })).toBe(
      'You said no to analytics.',
    );
  });

  it('writes the Profile summaries and setup', () => {
    const display = defaultDisplayPreferences();
    const app = defaultAppPreferences();
    expect(preferencesSummary(display, app)).toBe(
      'Standard colours and text · UTC with local time · auto-detect report type.',
    );
    expect(
      preferencesSummary(
        { ...display, colourVision: 'mono', textSize: 'large' },
        { ...app, showLocalTime: false, defaultReportType: 'TAF' },
      ),
    ).toBe('Shades only colours, large text · UTC · TAF by default.');
    expect(betaSummary(true)).toMatch(/^On\./);
    expect(betaSummary(false)).toMatch(/are hidden\.$/);
    expect(privacySummary(null)).toBe('Analytics is off. Nothing is sent.');
    expect(
      privacySummary({
        analytics: true,
        errorReports: false,
        recordedAt: '',
        source: 'banner',
      }),
    ).toBe('Usage analytics is on.');
    expect(setupItems(true, true, true).map((item) => item.done)).toEqual([
      true,
      true,
      true,
      false,
    ]);
    expect(setupItems(false, true, false).map((item) => item.done)).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });

  it('keeps every phase 3 string free of internal references', () => {
    const entries = collectPhase3Copy();
    expect(entries.length).toBeGreaterThan(80);
    expect(new Set(entries.map((entry) => entry.id)).size).toBe(entries.length);
    for (const entry of entries) {
      expect(findInternalDocRefs(entry.text), entry.id).toEqual([]);
    }
  });
});
