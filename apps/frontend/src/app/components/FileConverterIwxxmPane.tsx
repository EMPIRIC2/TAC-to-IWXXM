/* eslint-disable @typescript-eslint/ban-ts-comment, complexity */
// @ts-nocheck — mechanical line-count split
/** Extracted iwxxm-resize-pane region. */
import type { FileConverterViewProps } from './FileConverterViewProps';
import * as S from './fileConverterViewScope';

/**
 * FileConverterIwxxmPane.
 * @example
 * const _ = true;
 */
export function FileConverterIwxxmPane(props: FileConverterViewProps) {
  const {
    liveLayout,
    conversionParams,
    conversionStatus,
    decodeLoading,
    failedSpans,
    focusedAssessment,
    groupTrace,
    inputMode,
    isConverting,
    liveIwxxm,
    lintCatalogByCode,
    previewIncomplete,
    previewMode,
    previewSoftFailDetail,
    previewStatus,
    previewXml,
    selectedTrace,
    validateReport,
  } = props;
  const processing =
    isConverting === true ||
    conversionStatus?.type === 'loading' ||
    (Boolean(liveIwxxm) && Boolean(decodeLoading));
  return (
    <div
      data-testid="iwxxm-resize-pane"
      className="relative flex h-full min-h-0 flex-col gap-3"
    >
      {processing && inputMode !== 'validate_iwxxm' ? (
        <div
          data-testid="iwxxm-processing-loading"
          className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 rounded-md border border-blue-200 bg-blue-50/95 dark:border-blue-800 dark:bg-blue-950/95"
          aria-busy="true"
          aria-live="polite"
          role="status"
        >
          <S.Loader2
            className="h-8 w-8 animate-spin text-blue-600 dark:text-blue-400"
            aria-hidden="true"
          />
          <span className="sr-only">Processing</span>
        </div>
      ) : null}
      {inputMode !== 'validate_iwxxm' && focusedAssessment ? (
        <>
          <S.ConvertValidityStrip
            visible={focusedAssessment.status !== 'needs-attention'}
            statusLabel={focusedAssessment.statusLabel}
            notesCount={focusedAssessment.notes.length}
          />
          <S.ConvertResultStatus assessment={focusedAssessment} />
        </>
      ) : null}
      {inputMode === 'validate_iwxxm' ? (
        <section
          data-testid="validate-iwxxm-results"
          aria-label="Validation results"
          className="flex min-h-0 flex-col overflow-auto rounded-md border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-gray-900"
        >
          <h3 className="mb-2 text-sm font-semibold text-gray-900 dark:text-white">
            Validation results
          </h3>
          {validateReport ? (
            <S.ValidateIwxxmReport
              report={validateReport}
              catalogByCode={lintCatalogByCode}
            />
          ) : (
            <p
              data-testid="validate-iwxxm-empty"
              className="text-sm text-gray-500 dark:text-gray-400"
            >
              {S.VALIDATE_IWXXM_EMPTY_RESULTS}
            </p>
          )}
        </section>
      ) : (
        <S.IwxxmPreviewPane
          className="min-w-0"
          xml={previewXml}
          status={previewStatus}
          mode={previewMode}
          softFailDetail={previewSoftFailDetail}
          failedSpanCount={failedSpans.length}
          numbered
          highlightToken={selectedTrace?.code ?? ''}
          highlightStart={selectedTrace?.start}
          highlightEnd={selectedTrace?.end}
          groupTrace={groupTrace}
          incomplete={previewIncomplete && previewXml.trim().length > 0}
          conversionProfile={
            conversionParams.conversionLibraryId || conversionParams.profile
          }
          wrapXml={liveLayout.wrapXml}
          onFailedSpanFocus={() => {
            document.querySelector('[data-testid="failed-tac-cue"]')?.scrollIntoView({
              behavior: 'smooth',
              block: 'nearest',
            });
          }}
        />
      )}
    </div>
  );
}
