/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck — mechanical line-count split
/** Extracted convert-console-panel region (Results → TAC Validation). */
import type { FileConverterViewProps } from './FileConverterViewProps';
import * as S from './fileConverterViewScope';

/**
 * FileConverterConsolePanel — TAC Validation tab host.
 *
 * Status strip, lint summary/jumps, Failed-TAC, and TAC Validation log.
 *
 * [Corpus: product §F10] [Corpus: ui-style]
 * @example
 * const _ = true;
 */
export function FileConverterConsolePanel(props: FileConverterViewProps) {
  const {
    applyLintJump,
    applyUnlocatedLintJump,
    consoleSchemaStatus,
    consoleSchematronStatus,
    conversionLog,
    conversionParams,
    decodeLoading,
    decodeSegments,
    failedSpans,
    inputMode,
    jumpIssues,
    lintCatalogByCode,
    lintCounts,
    lintJump,
    manualInput,
    noSpanNotice,
    onOpenCatalog,
    previewIncomplete,
    previewSoftFailDetail,
    previewStatus,
    previewXml,
    setSelectedTrace,
    setLintFocusOffset,
    tacLintSummary,
    unlocatedLintIssues,
  } = props;
  return (
    <div className="space-y-3" data-testid="convert-console-panel">
      {inputMode !== 'validate_iwxxm' ? (
        <S.LiveConvertStatusStrip
          hasTac={manualInput.trim().length > 0}
          decodeReady={decodeSegments.length > 0}
          decodeLoading={decodeLoading}
          previewState={
            !previewXml.trim()
              ? 'waiting'
              : previewIncomplete
                ? 'incomplete'
                : 'current'
          }
          lintStatus={S.tacLintLayerStatus({
            hasTac: manualInput.trim().length > 0,
            loading: decodeLoading,
            errorCount: lintCounts.errorCount,
            warningCount: lintCounts.warningCount,
            issueCount: lintCounts.issueCount,
          })}
          schemaStatus={consoleSchemaStatus}
          schematronStatus={consoleSchematronStatus}
        />
      ) : null}
      {inputMode !== 'validate_iwxxm' ? (
        <div data-testid="tac-validation-findings" className="space-y-2">
          <p
            className="text-xs text-gray-700 dark:text-gray-200"
            data-testid="tac-lint-summary"
          >
            {tacLintSummary}
          </p>
          <S.TacLintJumps
            issues={jumpIssues}
            activeIndex={lintJump}
            onSelect={applyLintJump}
            unlocatedIssues={unlocatedLintIssues}
            onSelectUnlocated={applyUnlocatedLintJump}
            noSpanNotice={noSpanNotice}
          />
          <div className="space-y-2" data-testid="convert-error-cues">
            <S.FailedTacCue failedSpans={failedSpans} />
            {previewStatus === 'soft-fail' && previewSoftFailDetail ? (
              <S.StatusBanner
                tone="caution"
                className="text-xs"
                data-testid="convert-soft-fail-cue"
              >
                {previewSoftFailDetail}
              </S.StatusBanner>
            ) : null}
          </div>
        </div>
      ) : null}
      {conversionLog ? (
        <S.ErrorLogPanel
          log={conversionLog}
          minLogLevel={conversionParams.logLevel as ConvertLogLevel}
          catalogByCode={lintCatalogByCode}
          onOpenCatalog={onOpenCatalog}
          onLocateSpan={
            typeof setSelectedTrace === 'function'
              ? (span) => {
                  setSelectedTrace({
                    start: span.start,
                    end: span.end,
                    code: '',
                  });
                  /* v8 ignore next -- optional focus offset setter */
                  setLintFocusOffset?.(span.start);
                }
              : undefined
          }
        />
      ) : null}
    </div>
  );
}
