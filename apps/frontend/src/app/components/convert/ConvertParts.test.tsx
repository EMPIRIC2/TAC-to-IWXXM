/**
 * Convert parts on their own: the working panel before its first step, the
 * Files list with a failed report, the file picker, the result strip words,
 * and the draft hook's edges.
 * [Corpus: fr FR-085 FR-086] [Corpus: tests TC-UIR-226]
 */
import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useConvertDraft } from '@/hooks/useConvertDraft';
import { useConvertRun } from '@/hooks/useConvertRun';
import { DEFAULT_CONVERT_OPTIONS } from '@/models/workReport';
import { installWorkApi } from '@/test/workApiFake';
import { sampleReport } from '@/test/workSamples';
import * as upload from '@/utils/convertUpload';
import { historyBackend } from '@/utils/historyBackend';
import { resetWorkStore, subscribeWork } from '@/utils/workStore';
import { ConvertFilesList } from './ConvertFilesList';
import { ConvertOptionsDrawer } from './ConvertOptionsDrawer';
import { ConvertWorkingPanel } from './ConvertStatusPanels';
import { resultStrip } from './convertResultModel';

const toasts = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  message: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: toasts }));

afterEach(() => {
  vi.unstubAllGlobals();
  toasts.success.mockClear();
  toasts.error.mockClear();
  toasts.message.mockClear();
  resetWorkStore();
});

describe('Convert parts', () => {
  it('shows step 1 before the first step is reported', () => {
    render(<ConvertWorkingPanel progress={null} onCancel={() => undefined} />);
    expect(screen.getByTestId('convert-working')).toHaveTextContent('Step 1 of 3');
    expect(screen.getByTestId('convert-working-steps')).toHaveTextContent(
      '◐ Decode · working',
    );
  });

  it('marks a failed report in the Files list and cannot download it', () => {
    render(
      <ConvertFilesList
        files={[
          sampleReport('a', { outcome: 'failed', xml: null }),
          sampleReport('b', { tac: '', source: 'x.xml', outputName: 'x' }),
        ]}
        onDownload={vi.fn()}
        onRemove={vi.fn()}
        onZip={vi.fn()}
      />,
    );
    const rows = screen.getAllByTestId('convert-file-row');
    expect(rows[0]).toHaveTextContent('METAR TTPP 111800Z → Failed');
    expect(screen.getAllByRole('button', { name: /^Download/ })[0]).toBeDisabled();
    expect(rows[1]).toHaveTextContent('x.xml → x.xml');
  });

  it('opens the file picker and ignores an empty pick', async () => {
    const user = userEvent.setup();
    const onUpload = vi.fn();
    render(
      <ConvertOptionsDrawer
        open
        onClose={vi.fn()}
        options={DEFAULT_CONVERT_OPTIONS}
        detected="METAR"
        savedName="converted"
        isGuest
        uploadError={null}
        onOptions={vi.fn()}
        onUpload={onUpload}
        onSignIn={vi.fn()}
      />,
    );
    const input = screen.getByTestId('convert-file-input') as HTMLInputElement;
    const click = vi.spyOn(input, 'click');
    await user.click(screen.getByRole('button', { name: 'Choose file' }));
    expect(click).toHaveBeenCalled();
    act(() => {
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(onUpload).not.toHaveBeenCalled();
    expect(screen.getByText('Saves as converted.xml')).toBeInTheDocument();
  });

  it('words the not-valid strip without a message', () => {
    const strip = resultStrip(
      sampleReport('a', {
        validation: {
          state: 'failed',
          xsd: 'failed',
          schematron: 'todo',
          messages: [],
        },
      }),
    );
    expect(strip).toMatchObject({ tone: 'error', sub: 'Validation failed' });
  });
});

describe('draft hook edges', () => {
  it('ignores the Examples placeholder and explains an unexpected upload failure', async () => {
    const { result } = renderHook(() => useConvertDraft(historyBackend(undefined)));
    act(() => result.current.pickExample(''));
    expect(result.current.text).toBe('');
    vi.spyOn(upload, 'readReportFile').mockRejectedValueOnce(new Error('boom'));
    await act(() => result.current.upload(new File(['x'], 'x.txt')));
    expect(result.current.uploadError).toBe(
      'The file could not be read. Choose a text, XML or .gz file.',
    );
  });
});

describe('run hook edges', () => {
  it('ignores a second validate while one runs', async () => {
    installWorkApi();
    const backend = historyBackend(undefined);
    const { result } = renderHook(() => useConvertRun(backend, undefined));
    const report = sampleReport('v');
    let first: Promise<void> = Promise.resolve();
    act(() => {
      first = result.current.validate(report);
    });
    await act(() => result.current.validate(report));
    await act(() => first);
    expect(result.current.validating).toBe(false);
  });
});

describe('store listeners', () => {
  it('tells listeners about a reset', () => {
    const listener = vi.fn();
    const off = subscribeWork(listener);
    resetWorkStore();
    expect(listener).toHaveBeenCalled();
    off();
  });
});
