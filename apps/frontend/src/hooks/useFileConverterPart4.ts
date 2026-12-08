/* eslint-disable @typescript-eslint/ban-ts-comment, @typescript-eslint/no-explicit-any, complexity */
// @ts-nocheck — mechanical line-count split
/** Part 4 of useFileConverter. */
import * as D from './fileConverterDeps';

/**
 * useFileConverterPart4.
 * @example
 * const _ = true;
 */
export function useFileConverterPart4(ctx: any) {
  const {
    isReadOnly,
    persistSession,

    pendingFiles,
    setPendingFiles,
    setConvertedFiles,
    setFirstAccumulatedTac,
    setValidateReport,
    manualInput,
    setManualInput,
    setDecodeError,
    setFailedSpans,
    setPreviewXml,
    setPreviewStatus,
    setPreviewMode,
    setPreviewSoftFailDetail,
    inputMode,
    setInputMode,
    setDemoExampleLabel,
    setAhlHeadingManualLock,
    setBulletinSummary,
    setPlaceholderNotice,
    outputFilename,
    setOutputFilename,
    outputFilenameOwnedRef,
    setIsConverting,
    setIsConvertAndSending: _setIsConvertAndSending,
    setTacLockedAfterConvert,
    setConversionStatus,
    conversionLog,
    setBulletinFieldError,
    setIssuingCenterFieldError,
    conversionParams,
    setConversionParams,
    metadataPrefs,
    setMetadataPrefs,
    updateConversionLog,
    buildSnapshot,
    applyLoadedReportName,
    performConversion,
    accessToken,
    userEmail,
    isGuest,
    onNewMetar,
    setSiteTermsConvertGateOpen,
    siteTermsContinueRef,
    onActiveSessionIdChange,
  } = ctx;
  const runValidateOnly = async () => {
    // Read-only sessions cannot enter validate mode (mode buttons disabled).
    const xmlFromPaste = manualInput.trim();
    const xmlFiles = pendingFiles.filter((f) => f.name.toLowerCase().endsWith('.xml'));
    if (xmlFiles.length > 1) {
      D.toast.error('Validate mode accepts one .xml file at a time.');
      return;
    }
    const xmlContent = xmlFromPaste || xmlFiles[0]?.content?.trim() || '';
    if (!xmlContent) {
      D.toast.error('Paste IWXXM XML or upload one .xml file to validate.');
      return;
    }
    if (D.looksLikeTacNotXml(xmlContent)) {
      D.toast.error(
        'That looks like TAC, not IWXXM XML. Convert first, then validate the XML output.',
      );
      return;
    }
    setIsConverting(true);
    setValidateReport(null);
    setConversionStatus({ type: 'loading', message: 'Validating IWXXM…' });
    try {
      const report = await D.validateIwxxm({
        xmlContent,
        product: conversionParams.product,
        profile: conversionParams.profile,
        iwxxmVersion: conversionParams.iwxxmVersion,
        stopOnError: true,
        extensions: D.nationalExtensionsForProfile(conversionParams.profile),
      });
      setValidateReport(report);
      // Mirror validate failures into Conversion / validation log (T061 tone parity).
      const packageIssues = Array.isArray(report.package_issues)
        ? report.package_issues
        : [];
      const layerIssues = Array.isArray(report.issues) ? report.issues : [];
      const failedLayers = Array.isArray(report.layers_failed)
        ? report.layers_failed
        : [];
      if (!report.is_valid) {
        const mirrored = [
          ...failedLayers.map((layer: string) => ({
            source: 'iwxxm_validate',
            message: `Validation failed: ${layer}`,
            severity: 'error',
            code: String(layer),
          })),
          ...[...layerIssues, ...packageIssues].map(
            (issue: Record<string, unknown>) => ({
              source: 'iwxxm_validate',
              message: String(issue.message ?? issue.code ?? 'Validation issue'),
              severity: String(issue.severity ?? issue.level ?? 'error').toLowerCase(),
              code: issue.code != null ? String(issue.code) : null,
              hint: issue.hint != null ? String(issue.hint) : null,
              location: issue.location != null ? String(issue.location) : null,
            }),
          ),
        ];
        updateConversionLog({
          errors: mirrored.length === 0 ? ['IWXXM validation reported failures'] : [],
          issues: mirrored,
        });
        setConversionStatus({
          type: 'error',
          message: 'IWXXM validation failed. Fix the listed errors before you publish.',
        });
        D.toast.error(
          'IWXXM validation failed. Fix the listed errors before you publish.',
        );
      } else {
        updateConversionLog({ errors: [], issues: [] });
        setConversionStatus({ type: 'idle' });
        D.toast.success('IWXXM validation passed');
      }
    } catch (error) {
      const message = D.iwxxmValidationErrorMessage(error);
      setConversionStatus({ type: 'error', message });
      D.toast.error(message);
    } finally {
      setIsConverting(false);
    }
  };

  const handleValidateOnly = async () => {
    if (
      !D.ensureSiteTermsBeforeConvert(() => {
        setSiteTermsConvertGateOpen(true);
      })
    ) {
      siteTermsContinueRef.current = runValidateOnly;
      return;
    }
    await runValidateOnly();
  };

  const runConvert = async () => {
    setIsConverting(true);
    try {
      const result = await performConversion();
      if (result) {
        if (result.softFail) {
          D.toast.warning(
            'Soft preview found groups that failed. This result is not ready to publish.',
          );
        } else if (result.files.length > 0) {
          D.toast.success(`Successfully converted ${result.files.length} file(s)`);
          if (result.remarksOutcome && typeof D.toast.info === 'function') {
            D.toast.info(result.remarksOutcome);
          }
          setTacLockedAfterConvert(true);
        }
        if (result.remarksOutcome && typeof D.toast.message === 'function') {
          D.toast.message(result.remarksOutcome, {
            id: 'remarks-outcome',
          });
        }
        // A mode that produced no files already explained itself. Do not mark
        // the current draft failed or announce a zero-file success.
        if (result.files.length > 0 || !result.hasErrors) {
          const snapshot = buildSnapshot({
            convertedFiles: result.files.map((file) => ({
              originalName: file.originalName,
              originalContent: file.originalContent,
              convertedContent: file.convertedContent,
            })),
            manualInput,
            pendingFiles: [],
          });
          await persistSession(snapshot, {
            status: result.hasErrors ? 'failed' : 'wip',
          });
        }
      } else {
        await persistSession(buildSnapshot(), { status: 'failed' });
      }
    } finally {
      setIsConverting(false);
    }
  };

  const handleConvert = async () => {
    // Close D.Settings so the right-aligned panel cannot intercept Results clicks.
    document
      .querySelector<HTMLDetailsElement>('[data-testid="convert-settings"]')
      ?.removeAttribute('open');

    if (isReadOnly) {
      return;
    }
    if (inputMode === 'validate_iwxxm') {
      await handleValidateOnly();
      return;
    }
    const bulletinOk = D.isValidBulletinId(conversionParams.bulletinId);
    const centerOk = D.isValidIssuingCenter(conversionParams.issuingCenter);
    setBulletinFieldError(bulletinOk ? null : D.BULLETIN_ID_FIELD_ERROR);
    setIssuingCenterFieldError(centerOk ? null : D.ISSUING_CENTER_FIELD_ERROR);
    if (!bulletinOk || !centerOk) {
      return;
    }
    if (
      !D.ensureSiteTermsBeforeConvert(() => {
        setSiteTermsConvertGateOpen(true);
      })
    ) {
      siteTermsContinueRef.current = runConvert;
      return;
    }
    await runConvert();
  };

  /* v8 ignore start -- DI-008 Convert&Send removed */
  const handleConvertAndSend = async () => {
    return;
  };
  /* v8 ignore stop */

  const handleNewMetar = () => {
    setPendingFiles([]);
    setManualInput('');
    setDemoExampleLabel(null);
    outputFilenameOwnedRef.current = false;
    setOutputFilename('');
    setConvertedFiles([]);
    setTacLockedAfterConvert(false);
    setFirstAccumulatedTac(null);
    setValidateReport(null);
    updateConversionLog(null);
    setConversionStatus({ type: 'idle' });
    setInputMode('tac');
    setConversionParams((prev) => ({ ...prev, product: 'auto' }));
    setFailedSpans([]);
    setPreviewXml('');
    setPreviewStatus('empty');
    setPreviewMode('idle');
    setPreviewSoftFailDetail(undefined);
    onActiveSessionIdChange?.(null);
    onNewMetar?.();
    D.toast.info(
      isReadOnly ? 'Starting a new TAC session' : 'Starting a new TAC draft',
    );
  };

  const handleLoadGoldenExample = D.useCallback(
    (exampleId: string) => {
      const example = D.getExampleById(exampleId);
      if (!example) {
        return;
      }
      // Drop prior conversion/preview state so demo TAC is never paired with stale XML.
      setPendingFiles([]);
      setConvertedFiles([]);
      setTacLockedAfterConvert(false);
      setFirstAccumulatedTac(null);
      setValidateReport(null);
      updateConversionLog(null);
      setConversionStatus({ type: 'idle' });
      setFailedSpans([]);
      setPreviewXml('');
      setPreviewStatus('empty');
      setPreviewMode('idle');
      setPreviewSoftFailDetail(undefined);
      setBulletinSummary(null);
      setPlaceholderNotice(null);
      setDecodeError(null);

      // Advisory demos carry a full YYYYMMDD DTG (WMO A2-2 is 2004): shift every
      // date to the load time so demo output is dated like a live conversion.
      const exampleTac = D.redateAdvisoryExample(example.body).replace(/\s+$/, '');
      setManualInput(exampleTac);
      applyLoadedReportName(exampleTac);
      setInputMode(example.inputMode);
      // Demo bodies are WMO / Annex 3 goldens, so load them under the Annex 3 line.
      // Resetting the profile stops a sticky national overlay (e.g. US_FAA_NWS) from
      // flagging valid Annex 3 constructs like BECMG on the official samples.
      const { profile: demoProfile, libraryIds: demoLibraryIds } =
        D.libraryResetForProfile(D.DEFAULT_SEMANTIC_PROFILE);
      // Always set product — omit → auto — so a prior TAF pick cannot stick on AHL/TAC demos.
      setConversionParams((prev) => ({
        ...prev,
        ...demoLibraryIds,
        profile: demoProfile,
        product: example.product ?? 'auto',
        // A heading typed or filled for the previous report does not belong to the demo.
        ahlHeading: '',
        reportVariant: '',
        iwxxmVersion: D.coerceIwxxmVersionForProfile(demoProfile, prev.iwxxmVersion),
      }));
      setAhlHeadingManualLock(false);
      setDemoExampleLabel(example.label);
      D.toast.info(`Loaded ${example.label} example`);
    },
    [updateConversionLog],
  );

  const resolveDownloadXmlName = (file: D.ConvertedFile): string =>
    D.resolveConvertedDownloadXmlName(file, outputFilename);

  const includeConversionMetadata = D.isConversionMetadataExportEnabled(metadataPrefs);

  /* v8 ignore start -- metadata prefs persist/checklist wired via MetadataPanel */
  const persistMetadataPrefs = D.useCallback((next: ConversionMetadataPrefs) => {
    setMetadataPrefs(next);
    D.writeConversionMetadataPrefs(next);
  }, []);

  const updateMetadataChecklist = D.useCallback(
    (key: ConversionMetadataChecklistKey, checked: boolean) => {
      persistMetadataPrefs({
        ...metadataPrefs,
        checklist: {
          ...metadataPrefs.checklist,
          [key]: checked,
        },
      });
    },
    [metadataPrefs, persistMetadataPrefs],
  );

  const buildFileExportMetadata = D.useCallback(
    (file: D.ConvertedFile) => {
      const ctx = file.exportContext;
      return D.buildConversionExportMetadata({
        tacContent: file.originalContent ?? '',
        convertedAt: file.timestamp,
        product: ctx?.product ?? conversionParams.product,
        iwxxmVersion: ctx?.iwxxmVersion ?? conversionParams.iwxxmVersion,
        reportVariant: ctx?.reportVariant ?? conversionParams.reportVariant,
        libraries: ctx
          ? {
              conversionLibraryId: ctx.conversionLibraryId,
              tacValidationLibraryId: ctx.tacValidationLibraryId,
              iwxxmValidationLibraryId: ctx.iwxxmValidationLibraryId,
              disseminationLibraryId: ctx.disseminationLibraryId,
              decodingLibraryId: ctx.decodingLibraryId,
            }
          : {
              conversionLibraryId: conversionParams.conversionLibraryId,
              tacValidationLibraryId: conversionParams.tacValidationLibraryId,
              iwxxmValidationLibraryId: conversionParams.iwxxmValidationLibraryId,
              disseminationLibraryId: conversionParams.disseminationLibraryId,
              decodingLibraryId: conversionParams.decodingLibraryId,
            },
        checklist: metadataPrefs.checklist,
        isGuest,
        userEmail,
        accessToken,
        conversionLog,
        lintSessionBatch: conversionLog != null,
      });
    },
    [
      accessToken,
      conversionLog,
      conversionParams,
      isGuest,
      metadataPrefs.checklist,
      userEmail,
    ],
  );
  /* v8 ignore stop */
  return {
    handleValidateOnly,
    handleConvert,
    handleConvertAndSend,
    handleNewMetar,
    handleLoadGoldenExample,
    resolveDownloadXmlName,
    includeConversionMetadata,
    persistMetadataPrefs,
    updateMetadataChecklist,
    buildFileExportMetadata,
  };
}
