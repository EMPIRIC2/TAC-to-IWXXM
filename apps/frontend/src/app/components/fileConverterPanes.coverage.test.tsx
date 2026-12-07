/**
 * Cover Decode/IWXXM pane profile fallback branches (empty library id).
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FileConverterDecodePane } from './FileConverterDecodePane';
import { FileConverterIwxxmPane } from './FileConverterIwxxmPane';
import type { FileConverterViewProps } from './FileConverterViewProps';

vi.mock('./fileConverterViewScope', async () => {
  const actual = await vi.importActual<typeof import('./fileConverterViewScope')>(
    './fileConverterViewScope',
  );
  return {
    ...actual,
    DecodePanel: (props: { decodingProfile?: string; reportText?: string }) => (
      <div
        data-testid="decode-panel"
        data-profile={props.decodingProfile ?? ''}
        data-report={props.reportText ?? ''}
      />
    ),
    IwxxmPreviewPane: (props: { conversionProfile?: string }) => (
      <div data-testid="iwxxm-pane" data-profile={props.conversionProfile ?? ''} />
    ),
    libraryDisplayName: (id: string) => (id ? `name:${id}` : ''),
  };
});

function baseProps(
  overrides: Partial<FileConverterViewProps> = {},
): FileConverterViewProps {
  return {
    decodeSegments: [],
    decodeResiduals: [],
    decodeSummary: null,
    decodeProduct: 'metar',
    decodeLoading: false,
    decodeError: null,
    selectedTrace: null,
    setSelectedTrace: vi.fn(),
    conversionParams: {
      profile: 'ICAO_2025',
      decodingLibraryId: '',
      conversionLibraryId: '',
    },
    liveLayout: {
      density: 'detailed',
      wrapXml: true,
      span: 'normal',
      paneWidths: [34, 27, 39],
    },
    previewXml: '<iwxxm/>',
    previewIncomplete: false,
    previewSoftFailDetail: null,
    failedSpans: [],
    groupTrace: null,
    ...overrides,
  } as FileConverterViewProps;
}

describe('FileConverter pane profile fallbacks', () => {
  it('DecodePane omits decodingProfile when library id is empty', () => {
    render(<FileConverterDecodePane {...baseProps()} />);
    expect(screen.getByTestId('decode-panel')).toHaveAttribute('data-profile', '');
  });

  it('DecodePane passes reportText from string code', () => {
    render(
      <FileConverterDecodePane
        {...baseProps({
          code: 'METAR KJFK 121251Z',
          inputMode: 'convert_tac',
        } as Partial<FileConverterViewProps>)}
      />,
    );
    expect(screen.getByTestId('decode-panel')).toHaveAttribute(
      'data-report',
      'METAR KJFK 121251Z',
    );
  });

  it('DecodePane passes empty reportText when code is not a string', () => {
    render(
      <FileConverterDecodePane
        {...baseProps({
          code: undefined,
          inputMode: 'convert_tac',
        } as Partial<FileConverterViewProps>)}
      />,
    );
    expect(screen.getByTestId('decode-panel')).toHaveAttribute('data-report', '');
  });

  it('DecodePane explains decoder is TAC-only in validate IWXXM mode', () => {
    render(
      <FileConverterDecodePane
        {...baseProps({
          inputMode: 'validate_iwxxm',
        } as Partial<FileConverterViewProps>)}
      />,
    );
    expect(
      screen.getByText(/Decoder is available in TAC convert mode/i),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('decode-pane')).not.toBeInTheDocument();
  });

  it('DecodePane passes decodingProfile when library id is set', () => {
    render(
      <FileConverterDecodePane
        {...baseProps({
          inputMode: 'convert_tac',
          conversionParams: {
            profile: 'ICAO_2025',
            decodingLibraryId: 'LIB.DECODING.ICAO_2025',
            conversionLibraryId: '',
          },
        } as Partial<FileConverterViewProps>)}
      />,
    );
    expect(screen.getByTestId('decode-panel')).toHaveAttribute(
      'data-profile',
      'name:LIB.DECODING.ICAO_2025',
    );
    expect(screen.getByTestId('decode-pane')).toBeInTheDocument();
  });

  it('IwxxmPane falls back to conversion profile when library id is empty', () => {
    render(<FileConverterIwxxmPane {...baseProps()} />);
    expect(screen.getByTestId('iwxxm-pane')).toHaveAttribute(
      'data-profile',
      'ICAO_2025',
    );
  });
});
