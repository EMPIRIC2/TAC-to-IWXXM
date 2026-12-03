import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import { FileConverterConsolePanel } from './FileConverterConsolePanel';

vi.mock('./fileConverterViewScope', () => ({
  ErrorLogPanel: ({
    onLocateSpan,
  }: {
    onLocateSpan?: (span: { start: number; end: number }) => void;
  }) => (
    <button
      type="button"
      data-testid="mock-locate"
      onClick={() => onLocateSpan?.({ start: 2, end: 5 })}
    >
      locate
    </button>
  ),
  LiveConvertStatusStrip: () => <div data-testid="mock-strip" />,
  TacLintJumps: () => <div data-testid="mock-jumps" />,
  FailedTacCue: ({
    failedSpans,
  }: {
    failedSpans?: Array<{ start: number; end: number }>;
  }) =>
    failedSpans && failedSpans.length > 0 ? (
      <div data-testid="failed-tac-cue">Failed-TAC</div>
    ) : null,
  StatusBanner: ({ children }: { children: ReactNode }) => (
    <div data-testid="convert-soft-fail-cue">{children}</div>
  ),
  tacLintLayerStatus: () => 'idle',
}));

describe('FileConverterConsolePanel', () => {
  const baseProps = {
    inputMode: 'tac' as const,
    manualInput: 'METAR',
    previewXml: '',
    previewIncomplete: false,
    previewStatus: 'idle' as const,
    previewSoftFailDetail: null as string | null,
    decodeSegments: [],
    decodeLoading: false,
    decodeResiduals: [],
    lintCounts: { errorCount: 0, warningCount: 0, issueCount: 0 },
    convertIssueLayers: [],
    consoleSchemaStatus: 'idle' as const,
    consoleSchematronStatus: 'idle' as const,
    conversionLog: { errors: ['x'], issues: [] },
    conversionParams: { logLevel: 'INFO' },
    lintCatalogByCode: new Map(),
    tacLintSummary: 'TAC input: clear',
    jumpIssues: [],
    unlocatedLintIssues: [],
    lintJump: null,
    noSpanNotice: null,
    failedSpans: [] as Array<{ start: number; end: number }>,
    applyLintJump: vi.fn(),
    applyUnlocatedLintJump: vi.fn(),
  };

  it('S×read: hosts lint summary + jumps under TAC Validation findings', () => {
    render(<FileConverterConsolePanel {...baseProps} />);
    const host = screen.getByTestId('tac-validation-findings');
    expect(host).toContainElement(screen.getByTestId('tac-lint-summary'));
    expect(host).toContainElement(screen.getByTestId('mock-jumps'));
    expect(screen.getByTestId('convert-console-panel')).toContainElement(host);
  });

  it('S×read: locate span updates selected trace and focus offset', () => {
    const setSelectedTrace = vi.fn();
    const setLintFocusOffset = vi.fn();
    render(
      <FileConverterConsolePanel
        {...baseProps}
        setSelectedTrace={setSelectedTrace}
        setLintFocusOffset={setLintFocusOffset}
      />,
    );
    fireEvent.click(screen.getByTestId('mock-locate'));
    expect(setSelectedTrace).toHaveBeenCalledWith({
      start: 2,
      end: 5,
      code: '',
    });
    expect(setLintFocusOffset).toHaveBeenCalledWith(2);
  });

  it('M×create: Failed-TAC cue appears when spans are supplied', () => {
    render(
      <FileConverterConsolePanel {...baseProps} failedSpans={[{ start: 0, end: 4 }]} />,
    );
    expect(screen.getByTestId('convert-error-cues')).toContainElement(
      screen.getByTestId('failed-tac-cue'),
    );
  });

  it('M×update: soft-fail banner shows under findings when preview soft-fails', () => {
    render(
      <FileConverterConsolePanel
        {...baseProps}
        previewStatus="soft-fail"
        previewSoftFailDetail="Incomplete preview"
      />,
    );
    expect(screen.getByTestId('convert-soft-fail-cue')).toHaveTextContent(
      'Incomplete preview',
    );
  });

  it('M×delete: clearing failed spans removes Failed-TAC cue', () => {
    const { rerender } = render(
      <FileConverterConsolePanel {...baseProps} failedSpans={[{ start: 0, end: 4 }]} />,
    );
    expect(screen.getByTestId('failed-tac-cue')).toBeInTheDocument();
    rerender(<FileConverterConsolePanel {...baseProps} failedSpans={[]} />);
    expect(screen.queryByTestId('failed-tac-cue')).not.toBeInTheDocument();
  });

  it('F: without setSelectedTrace locate handler is omitted', () => {
    render(<FileConverterConsolePanel {...baseProps} />);
    fireEvent.click(screen.getByTestId('mock-locate'));
  });

  it('V+: validate_iwxxm mode omits findings host', () => {
    render(<FileConverterConsolePanel {...baseProps} inputMode="validate_iwxxm" />);
    expect(screen.queryByTestId('tac-validation-findings')).not.toBeInTheDocument();
    expect(screen.queryByTestId('mock-strip')).not.toBeInTheDocument();
  });

  it('V−: empty TAC still mounts findings host with idle summary', () => {
    render(
      <FileConverterConsolePanel
        {...baseProps}
        manualInput=""
        tacLintSummary="TAC input: not checked yet"
      />,
    );
    expect(screen.getByTestId('tac-lint-summary')).toHaveTextContent('not checked yet');
  });
});
