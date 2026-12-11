/**
 * Evolve-auto test matrix for frontend models + line-count gate
 * (EV-frontend-models-split).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import * as ModelsBarrel from './index';
import type { Airport } from './airport';
import type { HealthResponse, MassIngestResponse } from './api';
import type {
  ConversionParams,
  ConvertedFile,
  StoredConverterPreferences,
} from './fileConverter';
import type { LivePlace, LiveReport } from './liveMap';
import type {
  ConversionResponse,
  GroupTraceEntry,
  QualityMetricsIssue,
  QualityMetricsResidual,
} from './openapi';
import type {
  WorkSessionConversionLog,
  WorkSessionConversionParams,
  WorkSessionConvertResult,
} from './workSession';
import { airportsData } from '@/data/airportsCatalog';
import {
  conversionParamsFromStoredPreferences,
  initialConversionParams,
} from '@/utils/fileConverterParams';

const MAX_SOURCE_LINES = 500;

/**
 * Stryker runs tests from `.stryker-tmp/sandbox-*`, where source files carry
 * mutant instrumentation and are much longer. The gate must read the files
 * people edit, so a sandbox working directory maps back to the package root.
 */
function packageRootFromCwd(cwd: string): string {
  return cwd.replace(/[\\/]\.stryker-tmp[\\/]sandbox-[^\\/]+[\\/]?$/, '');
}

const SRC_ROOT = resolve(packageRootFromCwd(process.cwd()), 'src');

function walkTsFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (name === 'generated') continue;
      walkTsFiles(full, out);
      continue;
    }
    if (!/\.tsx?$/.test(name)) continue;
    if (/\.test\.tsx?$/.test(name)) continue;
    out.push(full);
  }
  return out;
}

function lineCountOffenders(root: string): { file: string; lines: number }[] {
  return walkTsFiles(root)
    .map((file) => {
      const lines = readFileSync(file, 'utf8').split(/\r?\n/).length;
      return { file: relative(root, file), lines };
    })
    .filter((row) => row.lines > MAX_SOURCE_LINES);
}

describe('frontend models split matrix', () => {
  it('exposes the models barrel', () => {
    expect(ModelsBarrel).toBeTruthy();
  });

  describe('validation success (V+)', () => {
    it('accepts a typed ConversionResponse with named group_trace entries', () => {
      const trace: GroupTraceEntry = {
        start: 0,
        end: 4,
        token: 'METAR',
        element: 'iwxxm:MeteorologicalAerodromeObservation',
        occurrence: 1,
        scope: 'line',
      };
      const payload: ConversionResponse = {
        results: [],
        errors: [],
        total_processed: 0,
        successful: 0,
        failed: 0,
        group_trace: [trace],
      };
      expect(payload.group_trace?.[0]?.token).toBe('METAR');
    });

    it('accepts stored preferences into ConversionParams (V+)', () => {
      const prefs: StoredConverterPreferences = {
        bulletinIdExample: 'SAAA00',
        product: 'METAR',
        strictLint: true,
      };
      const params = conversionParamsFromStoredPreferences(prefs);
      expect(params.bulletinId).toBe('SAAA00');
      expect(params.product).toBe('METAR');
      const _typed: ConversionParams = params;
      expect(_typed.iwxxmVersion).toBeTruthy();
    });
  });

  describe('validation failure (V−)', () => {
    it('rejects incomplete LivePlace contracts via runtime guard', () => {
      const bad: Partial<LivePlace> = { place_key: 'x' };
      const isLivePlace = (value: Partial<LivePlace>): value is LivePlace =>
        typeof value.place_key === 'string' &&
        typeof value.product === 'string' &&
        typeof value.latitude === 'number' &&
        typeof value.longitude === 'number' &&
        Array.isArray(value.reports);
      expect(isLivePlace(bad)).toBe(false);
    });

    it('falls back safely for empty preferences (V− path still yields params)', () => {
      const params = conversionParamsFromStoredPreferences({});
      const baseline = initialConversionParams();
      expect(params.profile).toBeTruthy();
      expect(typeof baseline.strictLint).toBe('boolean');
    });

    it('rejects mass-ingest responses missing results', () => {
      const candidate = {
        total: 1,
        successful: 0,
        failed: 1,
      } as Partial<MassIngestResponse>;
      expect(Array.isArray(candidate.results)).toBe(false);
    });
  });

  describe('mutation create/update/delete success', () => {
    it('creates a ConvertedFile card, updates resultCard, then deletes it', () => {
      let queue: ConvertedFile[] = [];
      const created: ConvertedFile = {
        id: 'c1',
        originalName: 'a.txt',
        originalContent: 'METAR KJFK 010000Z',
        convertedContent: '<xml/>',
        timestamp: 1,
        displayTitle: 'METAR KJFK 010000Z',
      };
      queue = [...queue, created];
      expect(queue).toHaveLength(1);
      queue = queue.map((item) =>
        item.id === 'c1'
          ? { ...item, resultCard: { errors: [], issues: [], ok: true } }
          : item,
      );
      expect(queue[0]?.resultCard?.ok).toBe(true);
      queue = queue.filter((item) => item.id !== 'c1');
      expect(queue).toHaveLength(0);
    });

    it('mutates work-session conversion params and log blobs', () => {
      let params: WorkSessionConversionParams = { product: 'METAR' };
      params = { ...params, issuingCenter: 'KJFK' };
      expect(params.issuingCenter).toBe('KJFK');
      let log: WorkSessionConversionLog = { errors: [], issues: [] };
      log = { errors: ['boom'], issues: [{ code: 'X', message: 'bad' }] };
      expect(log.errors).toHaveLength(1);
      const result: WorkSessionConvertResult = { content: '<xml/>', ok: true };
      expect(result.ok).toBe(true);
    });
  });

  describe('mutation failure', () => {
    it('rejects empty mass-ingest style payloads (non-dissem residual)', () => {
      const parseFiles = (raw: string): MassIngestResponse | null => {
        try {
          const parsed: unknown = JSON.parse(raw);
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            return null;
          }
          return parsed as MassIngestResponse;
        } catch {
          return null;
        }
      };
      expect(parseFiles('[]')).toBeNull();
      expect(parseFiles('{')).toBeNull();
      expect(parseFiles('{"accepted_count":0}')?.accepted_count).toBe(0);
    });
  });

  describe('read/query success', () => {
    it('loads airport catalog entries with Airport shape', () => {
      const sample: Airport | undefined = airportsData[0];
      expect(sample?.icao).toMatch(/^[A-Z0-9]{4}$/);
      expect(sample?.name.length).toBeGreaterThan(0);
    });

    it('types health and live report read models', () => {
      const health: HealthResponse = {
        status: 'healthy',
        version: '1',
        tac2iwxxm_available: true,
      };
      const report: LiveReport = { observed_at: '2026-01-01T00:00:00Z', tac: 'METAR' };
      expect(health.status).toBe('healthy');
      expect(report.tac).toContain('METAR');
    });
  });

  describe('read/query failure', () => {
    it('treats missing quality-metrics residual fields as empty', () => {
      const residual: QualityMetricsResidual = {};
      const issue: QualityMetricsIssue = {};
      expect(residual.message ?? null).toBeNull();
      expect(issue.code ?? null).toBeNull();
    });
  });

  describe('line-count gate', () => {
    it('keeps every application source file under 500 lines', () => {
      expect(lineCountOffenders(SRC_ROOT)).toEqual([]);
    });

    describe('offender detection', () => {
      let root = '';
      const write = (name: string, lines: number) => {
        const full = join(root, name);
        mkdirSync(resolve(full, '..'), { recursive: true });
        writeFileSync(full, Array.from({ length: lines }, () => '//').join('\n'));
      };
      beforeEach(() => {
        root = mkdtempSync(join(tmpdir(), 'line-gate-'));
      });
      afterEach(() => {
        rmSync(root, { recursive: true, force: true });
      });

      it('accepts a file at the limit', () => {
        write('ok.ts', MAX_SOURCE_LINES);
        expect(lineCountOffenders(root)).toEqual([]);
      });

      it('reports a file one line over the limit', () => {
        write('ok.ts', MAX_SOURCE_LINES);
        write(join('nested', 'big.tsx'), MAX_SOURCE_LINES + 1);
        expect(lineCountOffenders(root)).toEqual([
          { file: join('nested', 'big.tsx'), lines: MAX_SOURCE_LINES + 1 },
        ]);
      });

      it('ignores test files, generated code, and non-TypeScript files', () => {
        write('big.test.ts', MAX_SOURCE_LINES + 1);
        write(join('generated', 'big.ts'), MAX_SOURCE_LINES + 1);
        write('big.json', MAX_SOURCE_LINES + 1);
        expect(lineCountOffenders(root)).toEqual([]);
      });
    });

    describe('source root under Stryker', () => {
      it.each([
        ['/repo/apps/frontend/.stryker-tmp/sandbox-ipaJH5', '/repo/apps/frontend'],
        ['/repo/apps/frontend/.stryker-tmp/sandbox-ipaJH5/', '/repo/apps/frontend'],
        [
          'C:\\repo\\apps\\frontend\\.stryker-tmp\\sandbox-1234567',
          'C:\\repo\\apps\\frontend',
        ],
      ])('maps sandbox cwd %s to the package root', (cwd, expected) => {
        expect(packageRootFromCwd(cwd)).toBe(expected);
      });

      it.each([
        '/repo/apps/frontend',
        '/repo/stryker-tmp/sandbox-1/apps/frontend',
        '/repo/apps/frontend/.stryker-tmp',
        '/repo/.stryker-tmp/sandbox-1/apps/frontend',
      ])('leaves non-sandbox cwd %s unchanged', (cwd) => {
        expect(packageRootFromCwd(cwd)).toBe(cwd);
      });

      it('reads the real sources, not an instrumented sandbox copy', () => {
        expect(SRC_ROOT).not.toContain('.stryker-tmp');
        expect(statSync(SRC_ROOT).isDirectory()).toBe(true);
      });
    });
  });
});
