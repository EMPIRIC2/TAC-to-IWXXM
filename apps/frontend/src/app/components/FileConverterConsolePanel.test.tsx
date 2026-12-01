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
  tacLintLayerStatus: () => 'idle',
}));

describe('FileConverterConsolePanel', () => {
  const baseProps = {
    inputMode: 'tac' as const,
    manualInput: 'METAR',
    previewXml: '',
    previewIncomplete: false,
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
  };

  it('S: locate span updates selected trace and focus offset', () => {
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

  it('M: without setSelectedTrace locate handler is omitted', () => {
    render(<FileConverterConsolePanel {...baseProps} />);
    fireEvent.click(screen.getByTestId('mock-locate'));
  });
});
