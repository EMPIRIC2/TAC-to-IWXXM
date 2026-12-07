import { describe, expect, it } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useState } from 'react';

import { useFileConverterAhlAutofill } from './useFileConverterAhlAutofill';

const SPECI_BODY = 'SPECI SYCJ 261029Z VRB02KT 3000 BR FEW014 25/24 Q1012 NOSIG=';

type Params = {
  product: string;
  bulletinId: string;
  issuingCenter: string;
  ahlHeading: string;
};

function useHarness(isReadOnly = false) {
  const [manualInput, setManualInput] = useState('');
  const [conversionParams, setConversionParams] = useState<Params>({
    product: 'auto',
    bulletinId: '',
    issuingCenter: '',
    ahlHeading: '',
  });
  const { setAhlHeadingManualLock } = useFileConverterAhlAutofill({
    isReadOnly,
    manualInput,
    conversionParams,
    setConversionParams,
  });
  return {
    manualInput,
    setManualInput,
    conversionParams,
    setConversionParams,
    setAhlHeadingManualLock,
  };
}

describe('useFileConverterAhlAutofill', () => {
  it('V-: skips autofill when manual input is whitespace only', async () => {
    const { result } = renderHook(() => useHarness());
    act(() => {
      result.current.setManualInput('   ');
    });
    await waitFor(() => {
      expect(result.current.conversionParams.ahlHeading).toBe('');
    });
  });

  it('S: infers AHL from TAC paste into conversion params', async () => {
    const { result } = renderHook(() => useHarness());
    act(() => {
      result.current.setManualInput(`SAGY31 SYCJ 261029\n${SPECI_BODY}`);
    });
    await waitFor(() => {
      expect(result.current.conversionParams.ahlHeading).toBe('SAGY31 SYCJ 261029');
    });
    expect(result.current.conversionParams.bulletinId).toBe('SAGY31');
    expect(result.current.conversionParams.issuingCenter).toBe('SYCJ');
  });

  it('V-: skips autofill when operator locked the AHL field', async () => {
    const { result } = renderHook(() => useHarness());
    act(() => {
      result.current.setAhlHeadingManualLock(true);
      result.current.setManualInput(`SAGY31 SYCJ 261029\n${SPECI_BODY}`);
    });
    await waitFor(() => {
      expect(result.current.conversionParams.ahlHeading).toBe('');
    });
  });

  it('V-: skips autofill in read-only workbench', async () => {
    const { result } = renderHook(() => useHarness(true));
    act(() => {
      result.current.setManualInput(`SAGY31 SYCJ 261029\n${SPECI_BODY}`);
    });
    await waitFor(() => {
      expect(result.current.conversionParams.ahlHeading).toBe('');
    });
  });

  it('M: does not rewrite params when inferred AHL already matches', async () => {
    const { result } = renderHook(() => useHarness());
    act(() => {
      result.current.setConversionParams((prev) => ({
        ...prev,
        ahlHeading: 'SAGY31 SYCJ 261029',
        bulletinId: 'SAGY31',
        issuingCenter: 'SYCJ',
      }));
      result.current.setManualInput(`SAGY31 SYCJ 261029\n${SPECI_BODY}`);
    });
    await waitFor(() => {
      expect(result.current.conversionParams.ahlHeading).toBe('SAGY31 SYCJ 261029');
    });
    const snapshot = result.current.conversionParams;
    act(() => {
      result.current.setManualInput(`SAGY31 SYCJ 261029\n${SPECI_BODY}\n`);
    });
    await waitFor(() => {
      expect(result.current.conversionParams).toBe(snapshot);
    });
  });
});
