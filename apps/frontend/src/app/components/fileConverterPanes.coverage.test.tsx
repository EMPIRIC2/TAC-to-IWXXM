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
    DecodePanel: (props: { decodingProfile?: string }) => (
      <div data-testid="decode-panel" data-profile={props.decodingProfile ?? ''} />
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

  it('IwxxmPane falls back to conversion profile when library id is empty', () => {
    render(<FileConverterIwxxmPane {...baseProps()} />);
    expect(screen.getByTestId('iwxxm-pane')).toHaveAttribute(
      'data-profile',
      'ICAO_2025',
    );
  });
});
