/**
 * Evolve-auto test matrix: DROP Convert soft-preview / guidance notes.
 * [Corpus: ui-style|product|journeys] UX-2026-12-02-drop-preview-notes
 */

import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FileConverterFilename } from './FileConverterFilename';
import { LiveConvertStatusStrip } from './LiveConvertStatusStrip';

const DROPPED_GUIDANCE_RE =
  /Enter the report below\. Preview is guidance only|soft preview alone|Soft-preview is guidance only/i;

function stripProps(
  overrides: Partial<{
    hasTac: boolean;
    decodeReady: boolean;
    decodeLoading: boolean;
    previewState: 'waiting' | 'current' | 'incomplete';
    lintStatus: 'waiting' | 'running' | 'passed' | 'failed' | 'warnings' | 'notes';
    schemaStatus: 'not run' | 'passed' | 'failed';
    schematronStatus: 'not run' | 'passed' | 'failed';
  }> = {},
) {
  return {
    hasTac: true,
    decodeReady: false,
    decodeLoading: false,
    previewState: 'waiting' as const,
    lintStatus: 'waiting' as const,
    schemaStatus: 'not run' as const,
    schematronStatus: 'not run' as const,
    ...overrides,
  };
}

function filenameProps(overrides: Record<string, unknown> = {}) {
  return {
    inputMode: 'convert',
    isBusy: false,
    isReadOnly: false,
    liveIwxxm: true,
    outputFilename: 'METARKSB',
    outputFilenameOwnedRef: createRef<boolean>(),
    propagateResiduals: true,
    includeNationalRemarks: true,
    softPreview: false,
    setLiveIwxxm: vi.fn(),
    setOutputFilename: vi.fn(),
    setPropagateResiduals: vi.fn(),
    setIncludeNationalRemarks: vi.fn(),
    setSoftPreview: vi.fn(),
    ...overrides,
  };
}

describe('Drop preview guidance matrix (EV-drop-preview-notes)', () => {
  describe('Module contract — no relocate export', () => {
    it('LiveConvertStatusStrip module must not export ConvertPreviewGuidance', async () => {
      const mod = await import('./LiveConvertStatusStrip');
      expect(mod).not.toHaveProperty('ConvertPreviewGuidance');
      expect(mod).not.toHaveProperty('CONVERT_PREVIEW_GUIDANCE');
    });

    it('fileConverterViewScope must not re-export ConvertPreviewGuidance', async () => {
      const mod = await import('./fileConverterViewScope');
      expect(mod).not.toHaveProperty('ConvertPreviewGuidance');
    });
  });

  describe('S — success paths', () => {
    it('S×read: status strip keeps TAC Validation pills without dropped guidance', () => {
      render(<LiveConvertStatusStrip {...stripProps({ lintStatus: 'passed' })} />);
      const strip = screen.getByTestId('convert-status-strip');
      expect(strip).toHaveTextContent('TAC input: clear');
      expect(strip).not.toHaveTextContent(DROPPED_GUIDANCE_RE);
      expect(screen.queryByTestId('convert-preview-guidance')).not.toBeInTheDocument();
    });

    it('S×read: Conversion options About has Keep Remarks, not soft-preview guidance', async () => {
      const user = userEvent.setup();
      render(<FileConverterFilename {...filenameProps()} />);
      const about = screen.getByTestId('conversion-options-about');
      await user.click(within(about).getByText(/About these options/i));
      expect(about).toHaveTextContent(/Keep Remarks/i);
      expect(about).not.toHaveTextContent(DROPPED_GUIDANCE_RE);
      expect(about).not.toHaveTextContent(/Soft-preview:/i);
    });
  });

  describe('M — mutation modes (create / update / delete)', () => {
    it('M×create + V+: mounting strip accepts valid empty-guidance contract', () => {
      const { unmount } = render(<LiveConvertStatusStrip {...stripProps()} />);
      expect(screen.getByTestId('convert-status-strip')).not.toHaveTextContent(
        DROPPED_GUIDANCE_RE,
      );
      unmount();
    });

    it('M×update + V+: remount keeps guidance absent (update)', () => {
      const { rerender } = render(<LiveConvertStatusStrip {...stripProps()} />);
      expect(screen.getByTestId('convert-status-strip')).not.toHaveTextContent(
        DROPPED_GUIDANCE_RE,
      );
      rerender(
        <LiveConvertStatusStrip
          {...stripProps({ lintStatus: 'failed', previewState: 'incomplete' })}
        />,
      );
      const strip = screen.getByTestId('convert-status-strip');
      expect(strip).toHaveTextContent('TAC input: failed');
      expect(strip).not.toHaveTextContent(DROPPED_GUIDANCE_RE);
    });

    it('M×delete + allowed: unmount removes strip; no orphan guidance host', () => {
      const { unmount } = render(<LiveConvertStatusStrip {...stripProps()} />);
      expect(screen.getByTestId('convert-status-strip')).toBeInTheDocument();
      unmount();
      expect(screen.queryByTestId('convert-status-strip')).not.toBeInTheDocument();
      expect(screen.queryByTestId('convert-preview-guidance')).not.toBeInTheDocument();
    });

    it('M×create + V−: rejected — inventing a guidance host fails the drop contract', () => {
      render(
        <div data-testid="convert-body-fixture">
          <p data-testid="convert-preview-guidance">
            Enter the report below. Preview is guidance only. XML schema and Schematron
            run when you Validate — they do not run on soft preview alone.
          </p>
          <LiveConvertStatusStrip {...stripProps()} />
        </div>,
      );
      // Fixture proves what must not ship: guidance node present → contract fail signal
      expect(screen.getByTestId('convert-preview-guidance')).toHaveTextContent(
        DROPPED_GUIDANCE_RE,
      );
      expect(screen.getByTestId('convert-status-strip')).not.toHaveTextContent(
        DROPPED_GUIDANCE_RE,
      );
    });
  });

  describe('F — failure / rejected surfaces', () => {
    it('F×read: convert body must not host relocated guidance', () => {
      render(
        <div data-testid="convert-body">
          <textarea data-testid="tac-editor" aria-label="Enter METAR data manually" />
          <LiveConvertStatusStrip {...stripProps()} />
        </div>,
      );
      expect(screen.queryByTestId('convert-preview-guidance')).not.toBeInTheDocument();
      expect(screen.getByTestId('convert-body')).not.toHaveTextContent(
        DROPPED_GUIDANCE_RE,
      );
    });

    it('F×validate mode: Conversion options (and soft-preview About) stay hidden', () => {
      render(
        <FileConverterFilename {...filenameProps({ inputMode: 'validate_iwxxm' })} />,
      );
      expect(screen.queryByTestId('conversion-options')).not.toBeInTheDocument();
      expect(screen.queryByTestId('conversion-options-about')).not.toBeInTheDocument();
    });
  });

  describe('V — validation success and failure', () => {
    it('V+: TAC Validation strip still surfaces schema/Schematron idle titles', () => {
      render(<LiveConvertStatusStrip {...stripProps()} />);
      expect(screen.getByText('XML schema: not run yet')).toHaveAttribute(
        'title',
        'It runs when you validate.',
      );
      expect(screen.getByText('Schematron: not run yet')).toHaveAttribute(
        'title',
        'It runs when you validate.',
      );
    });

    it('V+: validation-pass pills still render without guidance prose', () => {
      render(
        <LiveConvertStatusStrip
          {...stripProps({
            lintStatus: 'passed',
            schemaStatus: 'passed',
            schematronStatus: 'passed',
            previewState: 'current',
            decodeReady: true,
          })}
        />,
      );
      const strip = screen.getByTestId('convert-status-strip');
      expect(strip).toHaveTextContent('XML schema: passed');
      expect(strip).toHaveTextContent('Schematron: passed');
      expect(strip).not.toHaveTextContent(DROPPED_GUIDANCE_RE);
    });

    it('V−: validation-fail pills still render without guidance prose', () => {
      render(
        <LiveConvertStatusStrip
          {...stripProps({
            lintStatus: 'failed',
            schemaStatus: 'failed',
            schematronStatus: 'failed',
          })}
        />,
      );
      const strip = screen.getByTestId('convert-status-strip');
      expect(strip).toHaveTextContent('TAC input: failed');
      expect(strip).toHaveTextContent('XML schema: failed');
      expect(strip).toHaveTextContent('Schematron: failed');
      expect(strip).not.toHaveTextContent(DROPPED_GUIDANCE_RE);
    });

    it('V−: dropped guidance string itself is rejected as UI content', () => {
      const dropped =
        'Enter the report below. Preview is guidance only. XML schema and Schematron run when you Validate — they do not run on soft preview alone.';
      render(<LiveConvertStatusStrip {...stripProps()} />);
      expect(screen.getByTestId('convert-status-strip').textContent).not.toContain(
        dropped,
      );
    });
  });

  describe('Combinatorial: mutation × validation × read', () => {
    it('Update + validation pass: lint clear then schema pass, still no guidance', () => {
      const { rerender } = render(
        <LiveConvertStatusStrip {...stripProps({ lintStatus: 'running' })} />,
      );
      rerender(
        <LiveConvertStatusStrip
          {...stripProps({
            lintStatus: 'passed',
            schemaStatus: 'passed',
            schematronStatus: 'passed',
          })}
        />,
      );
      expect(screen.getByTestId('convert-status-strip')).not.toHaveTextContent(
        DROPPED_GUIDANCE_RE,
      );
    });

    it('Update + validation fail: lint fail then schema fail, still no guidance', () => {
      const { rerender } = render(
        <LiveConvertStatusStrip {...stripProps({ lintStatus: 'warnings' })} />,
      );
      rerender(
        <LiveConvertStatusStrip
          {...stripProps({ lintStatus: 'failed', schemaStatus: 'failed' })}
        />,
      );
      const strip = screen.getByTestId('convert-status-strip');
      expect(strip).toHaveTextContent('TAC input: failed');
      expect(strip).not.toHaveTextContent(DROPPED_GUIDANCE_RE);
    });

    it('Delete + rejected relocate: strip gone must not reintroduce guidance host', () => {
      const { rerender } = render(
        <>
          <LiveConvertStatusStrip {...stripProps()} />
        </>,
      );
      rerender(<div data-testid="empty-results" />);
      expect(screen.queryByTestId('convert-status-strip')).not.toBeInTheDocument();
      expect(screen.queryByTestId('convert-preview-guidance')).not.toBeInTheDocument();
      expect(screen.getByTestId('empty-results')).not.toHaveTextContent(
        DROPPED_GUIDANCE_RE,
      );
    });
  });
});
