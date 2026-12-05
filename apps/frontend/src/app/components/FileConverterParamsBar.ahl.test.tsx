/**
 * Cover AHL heading onChange sync paths in FileConverterParamsBar.
 *
 * [Corpus: domain §AHL] [Corpus: evolve-auto test-matrix]
 */
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { FileConverterParamsBar } from './FileConverterParamsBar';
import type { FileConverterViewProps } from './FileConverterViewProps';

vi.mock('./fileConverterViewScope', async () => {
  const actual = await vi.importActual<typeof import('./fileConverterViewScope')>(
    './fileConverterViewScope',
  );
  return { ...actual };
});

const BASE_PARAMS = {
  ahlHeading: '',
  bulletinId: '',
  issuingCenter: '',
  profile: 'ICAO_2025',
  iwxxmVersion: '2023-1',
  onError: 'skip',
  logLevel: 'INFO',
};

function StatefulBar({
  onParams,
  initial = BASE_PARAMS,
}: {
  onParams?: (next: typeof BASE_PARAMS) => void;
  initial?: typeof BASE_PARAMS;
}) {
  const [conversionParams, setConversionParams] = useState(initial);
  const setBulletinFieldError = vi.fn();
  const setIssuingCenterFieldError = vi.fn();
  const props = {
    bulletinFieldError: null,
    issuingCenterFieldError: null,
    isParamsExpanded: true,
    conversionParams,
    setBulletinFieldError,
    setIssuingCenterFieldError,
    setIsParamsExpanded: vi.fn(),
    setConversionParams: (
      updater: typeof BASE_PARAMS | ((prev: typeof BASE_PARAMS) => typeof BASE_PARAMS),
    ) => {
      setConversionParams((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        onParams?.(next);
        return next;
      });
    },
  } as FileConverterViewProps;
  return <FileConverterParamsBar {...props} />;
}

describe('FileConverterParamsBar AHL heading', () => {
  it('S / V+: valid AHL syncs bulletinId and issuingCenter', () => {
    const seen: Array<typeof BASE_PARAMS> = [];
    render(<StatefulBar onParams={(n) => seen.push(n)} />);
    fireEvent.change(screen.getByTestId('ahl-heading-input'), {
      target: { value: 'saus31 kzny 121200' },
    });
    expect(seen.at(-1)).toEqual(
      expect.objectContaining({
        ahlHeading: 'SAUS31 KZNY 121200',
        bulletinId: 'SAUS31',
        issuingCenter: 'KZNY',
      }),
    );
  });

  it('V-: malformed AHL keeps prior bulletin fields', () => {
    const seen: Array<typeof BASE_PARAMS> = [];
    render(
      <StatefulBar
        initial={{ ...BASE_PARAMS, bulletinId: 'KEEP', issuingCenter: 'KEEP' }}
        onParams={(n) => seen.push(n)}
      />,
    );
    fireEvent.change(screen.getByTestId('ahl-heading-input'), {
      target: { value: 'BAD' },
    });
    expect(seen.at(-1)).toEqual(
      expect.objectContaining({
        ahlHeading: 'BAD',
        bulletinId: 'KEEP',
        issuingCenter: 'KEEP',
      }),
    );
  });

  it('V+: undefined ahlHeading renders empty controlled value', () => {
    const { ahlHeading: _omit, ...withoutAhl } = BASE_PARAMS;
    render(<StatefulBar initial={withoutAhl as typeof BASE_PARAMS} />);
    expect(screen.getByTestId('ahl-heading-input')).toHaveValue('');
  });
});
