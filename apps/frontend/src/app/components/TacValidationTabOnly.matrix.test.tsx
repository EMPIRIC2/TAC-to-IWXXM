/**
 * Evolve-auto test matrix — TAC Validation tab as sole findings host.
 *
 * [Corpus: product §F10] [Corpus: ui-style] [Corpus: journeys §UJ-089]
 * [Corpus: tests] evolve-auto test-matrix.md
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

import { FileConverterConsolePanel } from './FileConverterConsolePanel';
import { ErrorLogPanel } from './ErrorLogPanel';
import { CONVERT_TUTORIAL_FALLBACK } from '@/utils/convertTutorial';
import { CONVERT_RESULTS_TABS } from '@/utils/convertResultsDrawer';

vi.mock('./fileConverterViewScope', async () => {
  const actual = await vi.importActual<typeof import('./fileConverterViewScope')>(
    './fileConverterViewScope',
  );
  return {
    ...actual,
    LiveConvertStatusStrip: () => <div data-testid="mock-strip" />,
  };
});

const consoleBase = {
  inputMode: 'tac' as const,
  manualInput: 'METAR XXXX=',
  previewXml: '',
  previewIncomplete: false,
  previewStatus: 'idle' as const,
  previewSoftFailDetail: null as string | null,
  decodeSegments: [],
  decodeLoading: false,
  lintCounts: { errorCount: 1, warningCount: 0, issueCount: 1 },
  consoleSchemaStatus: 'not run' as const,
  consoleSchematronStatus: 'not run' as const,
  conversionLog: null,
  conversionParams: { logLevel: 'INFO' },
  lintCatalogByCode: new Map(),
  tacLintSummary: '1 error in the TAC',
  jumpIssues: [
    {
      start: 0,
      end: 5,
      message: 'Missing wind',
      severity: 'error',
    },
  ],
  unlocatedLintIssues: [],
  lintJump: null,
  noSpanNotice: null,
  failedSpans: [] as Array<{ start: number; end: number; message?: string }>,
  applyLintJump: vi.fn(),
  applyUnlocatedLintJump: vi.fn(),
};

describe('EV-tac-validation-tab-only matrix', () => {
  it('S: Results tab label remains TAC Validation (not Console / Issues)', () => {
    expect(CONVERT_RESULTS_TABS.find((t) => t.id === 'console')?.label).toBe(
      'TAC Validation',
    );
    expect(CONVERT_RESULTS_TABS.some((t) => /issue/i.test(t.label))).toBe(false);
  });

  it('S×read: findings + jumps render inside convert-console-panel', () => {
    render(<FileConverterConsolePanel {...consoleBase} />);
    const panel = screen.getByTestId('convert-console-panel');
    expect(panel).toContainElement(screen.getByTestId('tac-validation-findings'));
    expect(panel).toContainElement(screen.getByTestId('tac-lint-summary'));
    expect(
      screen.getByRole('group', { name: 'TAC Validation findings' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Error: Missing wind/i }),
    ).toBeInTheDocument();
  });

  it('M×create: Failed-TAC cue mounts under findings when spans arrive', () => {
    render(
      <FileConverterConsolePanel
        {...consoleBase}
        failedSpans={[{ start: 6, end: 10, message: 'BADTOKEN' }]}
      />,
    );
    expect(screen.getByTestId('convert-error-cues')).toContainElement(
      screen.getByTestId('failed-tac-cue'),
    );
  });

  it('M×update: soft-fail detail updates cue text', () => {
    const { rerender } = render(
      <FileConverterConsolePanel
        {...consoleBase}
        previewStatus="soft-fail"
        previewSoftFailDetail="First soft fail"
      />,
    );
    expect(screen.getByTestId('convert-soft-fail-cue')).toHaveTextContent(
      'First soft fail',
    );
    rerender(
      <FileConverterConsolePanel
        {...consoleBase}
        previewStatus="soft-fail"
        previewSoftFailDetail="Updated soft fail"
      />,
    );
    expect(screen.getByTestId('convert-soft-fail-cue')).toHaveTextContent(
      'Updated soft fail',
    );
  });

  it('M×delete: removing spans drops Failed-TAC', () => {
    const { rerender } = render(
      <FileConverterConsolePanel
        {...consoleBase}
        failedSpans={[{ start: 0, end: 3 }]}
      />,
    );
    expect(screen.getByTestId('failed-tac-cue')).toBeInTheDocument();
    rerender(<FileConverterConsolePanel {...consoleBase} failedSpans={[]} />);
    expect(screen.queryByTestId('failed-tac-cue')).not.toBeInTheDocument();
  });

  it('F: empty jump list does not invent a findings group', () => {
    render(
      <FileConverterConsolePanel
        {...consoleBase}
        jumpIssues={[]}
        tacLintSummary="TAC input: clear"
      />,
    );
    expect(
      screen.queryByRole('group', { name: 'TAC Validation findings' }),
    ).not.toBeInTheDocument();
  });

  it('V+: TAC Validation log title accepts valid log payload', () => {
    render(
      <ErrorLogPanel
        log={{
          errors: [],
          issues: [
            {
              source: 'lint',
              severity: 'warning',
              message: 'Dialect note',
              code: 'W1',
            },
          ],
        }}
      />,
    );
    expect(
      screen.getByRole('button', { name: /TAC Validation log \(1\)/i }),
    ).toBeInTheDocument();
  });

  it('V−: empty log omits TAC Validation log chrome', () => {
    const { container } = render(<ErrorLogPanel log={{ errors: [], issues: [] }} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('tutorial copy points at TAC Validation (no Fix highlighted issues)', () => {
    const fix = CONVERT_TUTORIAL_FALLBACK.steps.find((s) => s.id === 'fix');
    const results = CONVERT_TUTORIAL_FALLBACK.steps.find((s) => s.id === 'results');
    expect(fix?.title).toMatch(/TAC Validation/i);
    expect(fix?.title).not.toMatch(/highlighted issues/i);
    expect(results?.body).toMatch(/TAC Validation/i);
    expect(results?.body).not.toMatch(/conversion log/i);
  });
});
