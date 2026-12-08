/* eslint-disable @typescript-eslint/ban-ts-comment, @typescript-eslint/no-explicit-any */
// @ts-nocheck — mechanical hook slice
/**
 * Auto-fill operator AHL from TAC context until the operator edits the field.
 *
 * [Corpus: domain §AHL] [Corpus: ui-style]
 */
import * as D from './fileConverterDeps';

/**
 * Sync inferred AHL into conversion params when not manually locked.
 *
 * @example
 * const _ = true;
 */
export function useFileConverterAhlAutofill(ctx: any) {
  const { isReadOnly, manualInput, conversionParams, setConversionParams } = ctx;
  const ahlHeadingManualRef = D.useRef(false);
  const setAhlHeadingManualLock = D.useCallback((locked: boolean) => {
    ahlHeadingManualRef.current = locked;
  }, []);

  D.useEffect(() => {
    if (isReadOnly || ahlHeadingManualRef.current) {
      return;
    }
    const tac = manualInput.trim();
    if (!tac) {
      return;
    }
    const product = D.resolveConvertProduct(conversionParams.product, tac);
    const inferred = D.inferOperatorAhlHeading(tac, {
      product,
      bulletinId: conversionParams.bulletinId,
      issuingCenter: conversionParams.issuingCenter,
    });
    if (!inferred) {
      // No heading fits this TAC. Drop one carried over from another report
      // (file, session, or example) so convert does not send a stale heading.
      setConversionParams((prev) =>
        prev.ahlHeading.trim() && !D.ahlFitsProduct(prev.ahlHeading, product)
          ? { ...prev, ahlHeading: '' }
          : prev,
      );
      return;
    }
    setConversionParams((prev) => {
      if (prev.ahlHeading.trim() === inferred.ahl) {
        return prev;
      }
      return {
        ...prev,
        ahlHeading: inferred.ahl,
        bulletinId: prev.bulletinId.trim() ? prev.bulletinId : inferred.bulletinId,
        issuingCenter: prev.issuingCenter.trim()
          ? prev.issuingCenter
          : inferred.issuingCenter,
      };
    });
  }, [
    isReadOnly,
    manualInput,
    conversionParams.bulletinId,
    conversionParams.issuingCenter,
    conversionParams.product,
    setConversionParams,
    ahlHeadingManualRef,
  ]);

  return { setAhlHeadingManualLock };
}
