import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { KEEP_REMARKS_HELP, KEEP_REMARKS_LABEL } from './KeepRemarksControl';
import { FileConverterFilename } from './FileConverterFilename';

function baseProps(overrides: Record<string, unknown> = {}) {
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

describe('FileConverterFilename — conversion options strip', () => {
  it('Keep Remarks; no Live IWXXM on Convert', () => {
    render(<FileConverterFilename {...baseProps()} />);
    const block = screen.getByTestId('conversion-options');
    expect(within(block).getByText(KEEP_REMARKS_LABEL)).toBeInTheDocument();
    expect(within(block).queryByTestId('live-iwxxm-toggle')).not.toBeInTheDocument();
  });
  it('About help', async () => {
    const user = userEvent.setup();
    render(<FileConverterFilename {...baseProps()} />);
    const about = screen.getByTestId('conversion-options-about');
    await user.click(within(about).getByText(/About these options/i));
    expect(within(about).getByText(KEEP_REMARKS_HELP)).toBeInTheDocument();
    expect(about).not.toHaveTextContent(/Soft-preview is guidance only/i);
    expect(about).not.toHaveTextContent(/Soft-preview:/i);
  });
  it('mutates Keep Remarks', async () => {
    const user = userEvent.setup();
    const setPropagateResiduals = vi.fn();
    const setIncludeNationalRemarks = vi.fn();
    render(
      <FileConverterFilename
        {...baseProps({ setPropagateResiduals, setIncludeNationalRemarks })}
      />,
    );
    await user.click(screen.getByTestId('keep-remarks-toggle'));
    expect(setPropagateResiduals).toHaveBeenCalledWith(false);
    expect(setIncludeNationalRemarks).toHaveBeenCalledWith(false);
  });
  it('read-only disables', () => {
    render(<FileConverterFilename {...baseProps({ isReadOnly: true })} />);
    expect(screen.getByTestId('keep-remarks-toggle')).toBeDisabled();
  });
  it('hides validate mode', () => {
    render(<FileConverterFilename {...baseProps({ inputMode: 'validate_iwxxm' })} />);
    expect(screen.queryByTestId('conversion-options')).not.toBeInTheDocument();
  });
});
