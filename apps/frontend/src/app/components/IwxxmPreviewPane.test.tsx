/**
 * T3.3 / TC-F10-001 — IWXXM preview pane (S013 / EV-009, F10).
 */

import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IwxxmPreviewPane } from './IwxxmPreviewPane';

const SAMPLE_XML =
  '<?xml version="1.0"?><iwxxm:METAR><iwxxm:observation/></iwxxm:METAR>';

describe('IwxxmPreviewPane', () => {
  it('pretty-prints XML in the pane', () => {
    render(<IwxxmPreviewPane xml={SAMPLE_XML} status="passed" mode="soft-preview" />);
    const pre = screen.getByTestId('iwxxm-preview-xml');
    expect(pre.textContent).toMatch(/<iwxxm:METAR>/);
    expect(pre.textContent).toMatch(/\n/);
  });

  it('shows Soft preview — not for publish badge with plain-language soft-fail copy', () => {
    render(
      <IwxxmPreviewPane
        xml={SAMPLE_XML}
        status="soft-fail"
        mode="soft-preview"
        softFailDetail="Some groups could not be converted. Fix highlighted spans, then retry."
      />,
    );
    expect(screen.getByTestId('iwxxm-preview-badge')).toHaveTextContent(
      /Soft preview, not for publishing/i,
    );
    expect(screen.queryByText(/LAYER12_SOFT_FAIL/)).not.toBeInTheDocument();
    expect(screen.getByTestId('iwxxm-preview-soft-fail')).toHaveTextContent(
      /could not be converted/i,
    );
  });

  it('shows Valid when the preview succeeds', () => {
    render(<IwxxmPreviewPane xml={SAMPLE_XML} status="passed" mode="live" />);
    expect(screen.getByTestId('iwxxm-preview-badge')).toHaveTextContent(
      /Live preview — not full validate/i,
    );
    expect(screen.queryByText(/^Valid$/)).not.toBeInTheDocument();
    expect(screen.queryByText('Passed')).not.toBeInTheDocument();
  });

  it('shows Passed only on hard-convert passed preview', () => {
    render(<IwxxmPreviewPane xml={SAMPLE_XML} status="passed" mode="hard" />);
    expect(screen.getByTestId('iwxxm-preview-badge')).toHaveTextContent(/^Passed$/);
  });

  it('never shows Valid on soft-preview even when status is passed', () => {
    render(<IwxxmPreviewPane xml={SAMPLE_XML} status="passed" mode="soft-preview" />);
    expect(screen.getByTestId('iwxxm-preview-badge')).toHaveTextContent(
      /Soft preview, not for publishing/i,
    );
    expect(screen.queryByText(/^Valid$/)).not.toBeInTheDocument();
    expect(screen.queryByText('Passed')).not.toBeInTheDocument();
  });

  it('soft-preview incomplete visibility cue never claims Valid (TC-F10-001)', () => {
    render(
      <IwxxmPreviewPane
        xml={SAMPLE_XML}
        status="soft-fail"
        mode="soft-preview"
        incomplete
        softFailDetail="MISSING_VISIBILITY: This METAR is missing visibility or CAVOK."
        failedSpanCount={1}
      />,
    );
    expect(screen.queryByText(/^Valid$/)).not.toBeInTheDocument();
    expect(screen.getByTestId('iwxxm-preview-incomplete')).toBeInTheDocument();
    expect(screen.getByTestId('iwxxm-preview-soft-fail')).toHaveTextContent(
      /MISSING_VISIBILITY/,
    );
  });

  it('does not say Passed when the preview is incomplete', () => {
    render(
      <IwxxmPreviewPane xml={SAMPLE_XML} status="passed" mode="live" incomplete />,
    );
    expect(screen.queryByText('Passed')).not.toBeInTheDocument();
    expect(screen.queryByTestId('iwxxm-preview-badge')).not.toBeInTheDocument();
    expect(screen.getByTestId('iwxxm-preview-incomplete')).toHaveTextContent(
      'Needs attention. Do not publish. Fix the TAC errors first.',
    );
  });

  it('links failed-span count to onFailedSpanFocus callback', async () => {
    const user = userEvent.setup();
    const onFocus = vi.fn();
    render(
      <IwxxmPreviewPane
        xml={SAMPLE_XML}
        status="soft-fail"
        mode="soft-preview"
        failedSpanCount={3}
        onFailedSpanFocus={onFocus}
      />,
    );
    await user.click(screen.getByTestId('iwxxm-preview-failed-count'));
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('iwxxm-preview-failed-count')).toHaveTextContent('3');
  });

  it('uses the singular label for one failed span', () => {
    render(
      <IwxxmPreviewPane
        xml={SAMPLE_XML}
        status="soft-fail"
        mode="soft-preview"
        failedSpanCount={1}
      />,
    );
    expect(screen.getByTestId('iwxxm-preview-failed-count')).toHaveTextContent(
      '1 failed span',
    );
  });

  it('shows most recent XML only (replaces prior content)', () => {
    const { rerender } = render(
      <IwxxmPreviewPane xml="<a/>" status="passed" mode="live" />,
    );
    expect(screen.getByTestId('iwxxm-preview-xml')).toHaveTextContent('<a/>');
    rerender(<IwxxmPreviewPane xml="<b/>" status="passed" mode="live" />);
    expect(screen.getByTestId('iwxxm-preview-xml')).toHaveTextContent('<b/>');
    expect(screen.getByTestId('iwxxm-preview-xml')).not.toHaveTextContent('<a/>');
  });

  it('uses responsive stacking classes (side-by-side from lg)', () => {
    const { container } = render(
      <IwxxmPreviewPane xml={SAMPLE_XML} status="passed" mode="soft-preview" />,
    );
    const root = container.querySelector('[data-testid="iwxxm-preview-pane"]');
    // UX-2026-11-10-recent-work-rail-results-fill — fill drawer by default
    expect(root?.className).toContain('h-full');
    expect(root?.className).not.toContain('max-h-80');
    expect(root?.className).not.toContain('min-h-[100dvh]');
  });

  it('offers Expand preview and grows past drawer fill when expanded', async () => {
    const user = userEvent.setup();
    render(<IwxxmPreviewPane xml={SAMPLE_XML} status="passed" mode="live" />);
    const root = screen.getByTestId('iwxxm-preview-pane');
    const expand = screen.getByTestId('iwxxm-preview-expand');
    expect(expand).toHaveAttribute('aria-expanded', 'false');
    expect(expand).toHaveAccessibleName(/expand preview/i);
    expect(root.className).toContain('h-full');
    expect(root.className).not.toContain('max-h-80');
    expect(root).toHaveAttribute('data-expanded', 'false');

    await user.click(expand);

    expect(expand).toHaveAttribute('aria-expanded', 'true');
    expect(expand).toHaveAccessibleName(/collapse preview/i);
    expect(root).toHaveAttribute('data-expanded', 'true');
    expect(root.className).not.toContain('max-h-80');
    expect(root.className).toMatch(/max-h-\[min\(70dvh/);

    await user.click(expand);
    expect(root).toHaveAttribute('data-expanded', 'false');
    expect(root.className).toContain('h-full');
    expect(root.className).not.toContain('max-h-80');
  });

  it('numbers lines, names the conversion profile, and marks the selected group', () => {
    render(
      <IwxxmPreviewPane
        xml={'preview\n\nTTPP'}
        status="soft-fail"
        mode="live"
        numbered
        highlightToken="TTPP"
        incomplete
        conversionProfile="ICAO Annex 3"
      />,
    );
    expect(screen.getByTestId('iwxxm-conversion-profile')).toHaveTextContent(
      'Conversion profile: ICAO Annex 3',
    );
    expect(screen.getByTestId('iwxxm-preview-incomplete')).toHaveTextContent(
      'Needs attention. Do not publish. Fix the TAC errors first.',
    );
    expect(screen.getByTestId('iwxxm-preview-line-hit')).toHaveTextContent('TTPP');
  });

  it('marks the paired cloud layer and leaves the other layer alone', () => {
    const xml = [
      '<iwxxm:cloud>',
      '<iwxxm:CloudLayer>FEW</iwxxm:CloudLayer>',
      '<iwxxm:CloudLayer>SCT</iwxxm:CloudLayer>',
      '</iwxxm:cloud>',
    ].join('\n');
    render(
      <IwxxmPreviewPane
        xml={xml}
        status="passed"
        mode="live"
        numbered
        highlightToken="SCT"
        highlightStart={4}
        highlightEnd={7}
        groupTrace={[
          {
            start: 4,
            end: 7,
            token: 'SCT',
            element: 'CloudLayer',
            occurrence: 1,
            scope: 'block',
          },
        ]}
      />,
    );
    const hits = screen.getAllByTestId('iwxxm-preview-line-hit');
    expect(hits).toHaveLength(1);
    expect(hits[0]).toHaveTextContent('SCT');
  });

  it('can keep each XML line on one row', () => {
    render(
      <IwxxmPreviewPane xml={SAMPLE_XML} status="passed" mode="live" wrapXml={false} />,
    );
    expect(screen.getByTestId('iwxxm-preview-xml')).toHaveClass('whitespace-pre');
  });

  it('shows empty placeholder when no XML yet', () => {
    render(<IwxxmPreviewPane xml="" status="empty" mode="idle" />);
    expect(screen.getByTestId('iwxxm-preview-empty')).toBeInTheDocument();
  });
});
