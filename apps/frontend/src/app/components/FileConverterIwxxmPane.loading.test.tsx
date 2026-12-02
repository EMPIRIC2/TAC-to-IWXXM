/**
 * Issue A — processing shows loading graphic only.
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FileConverterIwxxmPane } from './FileConverterIwxxmPane';
import type { FileConverterViewProps } from './FileConverterViewProps';

vi.mock('./fileConverterViewScope', async () => {
  const actual = await vi.importActual<typeof import('./fileConverterViewScope')>(
    './fileConverterViewScope',
  );
  return {
    ...actual,
    IwxxmPreviewPane: () => <div data-testid="iwxxm-preview-pane-mock" />,
    ConvertValidityStrip: () => null,
    ConvertResultStatus: () => null,
    Loader2: (props: { className?: string }) => (
      <svg data-testid="loader-icon" className={props.className} />
    ),
  };
});

function baseProps(
  overrides: Partial<FileConverterViewProps> = {},
): FileConverterViewProps {
  return {
    liveLayout: { wrapXml: true },
    conversionParams: { profile: 'ICAO', conversionLibraryId: '' },
    conversionStatus: { type: 'idle' },
    decodeLoading: false,
    failedSpans: [],
    focusedAssessment: null,
    groupTrace: [],
    inputMode: 'tac',
    isConverting: false,
    liveIwxxm: true,
    lintCatalogByCode: new Map(),
    previewIncomplete: false,
    previewMode: 'idle',
    previewSoftFailDetail: '',
    previewStatus: 'empty',
    previewXml: '<iwxxm>stale</iwxxm>',
    selectedTrace: null,
    validateReport: null,
    ...overrides,
  } as FileConverterViewProps;
}

describe('FileConverterIwxxmPane loading-only', () => {
  it('S converting', () => {
    render(<FileConverterIwxxmPane {...baseProps({ isConverting: true })} />);
    expect(screen.getByTestId('iwxxm-processing-loading')).toBeInTheDocument();
    expect(screen.getByTestId('iwxxm-preview-pane-mock')).toBeInTheDocument();
  });
  it('S live decode', () => {
    render(<FileConverterIwxxmPane {...baseProps({ decodeLoading: true })} />);
    expect(screen.getByTestId('iwxxm-processing-loading')).toBeInTheDocument();
  });
  it('S idle shows preview', () => {
    render(<FileConverterIwxxmPane {...baseProps()} />);
    expect(screen.queryByTestId('iwxxm-processing-loading')).toBeNull();
    expect(screen.getByTestId('iwxxm-preview-pane-mock')).toBeInTheDocument();
  });
});
