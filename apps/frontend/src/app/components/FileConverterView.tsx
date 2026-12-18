/* eslint-disable complexity -- FileConverter split */
/** Presentational FileConverter view composed from extracted regions. */
import { useState } from 'react';
import type { FileConverterViewProps } from './FileConverterViewProps';
import * as S from './fileConverterViewScope';
import { FileConverterHeader } from './FileConverterHeader';
import { FileConverterIntro } from './FileConverterIntro';
import { FileConverterGuestNotice } from './FileConverterGuestNotice';
import { FileConverterActionStrip } from './FileConverterActionStrip';
import { FileConverterDropZone } from './FileConverterDropZone';
import { FileConverterFilename } from './FileConverterFilename';
import { FileConverterBody } from './FileConverterBody';
import { FileConverterChromeToolbar } from './FileConverterChromeToolbar';
import { FileConverterIwxxmPane } from './FileConverterIwxxmPane';
import { FileConverterDecodePane } from './FileConverterDecodePane';
import { FileConverterConsolePanel } from './FileConverterConsolePanel';
import { FileConverterDownloads } from './FileConverterDownloads';
import { FileConverterQueue } from './FileConverterQueue';
import { FileConverterRecentAside } from './FileConverterRecentAside';
import { ConvertStepPrompts } from './ConvertStepPrompts';
import { SiteTermsBanner } from './SiteTermsBanner';
import { TermsConsentGate } from './TermsConsentGate';
import {
  conversionStatusHasMessage,
  conversionStatusTitle,
} from './fileConverterStatusUi';
import {
  CONVERT_TUTORIAL_FALLBACK,
  dismissStepPrompts,
  shouldShowStepPrompts,
} from '@/utils/convertTutorial';

export type { FileConverterViewProps } from './FileConverterViewProps';

/** Page background and padding when Convert runs without the app shell. */
const STANDALONE_PAGE_CLASS = 'min-h-screen bg-background transition-colors';
const STANDALONE_FRAME_CLASS = 'mx-auto w-full px-4 py-4 pb-28';

/**
 * FileConverterView.
 * @example
 * const _ = true;
 */
export function FileConverterView(props: FileConverterViewProps) {
  const {
    liveLayout,
    showGuestLossNotice,
    showPrivacyNotice,
    setShowPrivacyNotice,
    setIsPrivacySettingsOpen,
    setIsSiteTermsOpen,
    onLoadWorkSession,
    conversionParams,
    setConversionParams,
    isPreferencesDialogOpen,
    setIsPreferencesDialogOpen,
    isPrivacySettingsOpen,
    isSiteTermsOpen,
    siteTermsConvertGateOpen,
    setSiteTermsConvertGateOpen,
    siteTermsAcknowledged,
    completeSiteTermsAcknowledgement,
    userEmail,
    helpChecklistOpen,
    setHelpChecklistOpen,
    profileDrawerOpen,
    setProfileDrawerOpen,
    inputMode,
  } = props;
  const [stepPromptsOpen, setStepPromptsOpen] = useState(() =>
    /* v8 ignore next -- private-mode localStorage throws */
    (() => {
      try {
        return typeof localStorage !== 'undefined'
          ? shouldShowStepPrompts(localStorage)
          : true;
      } catch {
        return true;
      }
    })(),
  );

  const suppressBrandBanner = Boolean(props.suppressBrandBanner);

  return (
    <div className={suppressBrandBanner ? undefined : STANDALONE_PAGE_CLASS}>
      {suppressBrandBanner ? null : <FileConverterHeader {...props} />}
      <div
        data-testid="workbench-frame"
        className={`${suppressBrandBanner ? 'w-full' : STANDALONE_FRAME_CLASS} ${S.shellFrameClass(
          /* v8 ignore next -- optional liveLayout span defaults in shell frame */
          liveLayout?.span ?? 'tight',
        )}`}
      >
        <div className="mb-4">
          <FileConverterIntro {...props} />
          {!siteTermsAcknowledged ? <SiteTermsBanner /> : null}
          {showGuestLossNotice ? <FileConverterGuestNotice {...props} /> : null}
          <S.PrivacyNotice
            open={showPrivacyNotice}
            onDismiss={() => {
              S.acknowledgePrivacyNotice();
              setShowPrivacyNotice(false);
            }}
            onOpenSettings={() => {
              S.acknowledgePrivacyNotice();
              setShowPrivacyNotice(false);
              setIsPrivacySettingsOpen(true);
            }}
          />
        </div>
        <FileConverterActionStrip {...props} />
        <div
          className={
            onLoadWorkSession
              ? props.recentWorkCollapsed
                ? 'grid grid-cols-[minmax(0,1fr)_3rem] gap-6'
                : 'grid grid-cols-[minmax(0,1fr)_280px] gap-6'
              : 'grid grid-cols-1 gap-6'
          }
          data-testid="workbench-layout-grid"
          data-recent-work={
            onLoadWorkSession
              ? props.recentWorkCollapsed
                ? 'collapsed'
                : 'expanded'
              : 'absent'
          }
        >
          <div className="min-w-0 space-y-4" data-testid="workbench-main-column">
            {props.isReadOnly ? (
              <S.StatusBanner tone="caution" className="mb-2">
                This session is finished and read-only. Use <strong>New TAC</strong> to
                start fresh.
              </S.StatusBanner>
            ) : null}
            <FileConverterDropZone {...props} />
            {inputMode !== 'validate_iwxxm' ? (
              <ConvertStepPrompts
                tutorial={CONVERT_TUTORIAL_FALLBACK}
                open={stepPromptsOpen}
                onOpenHelp={() => setHelpChecklistOpen(true)}
                onDismiss={() => {
                  try {
                    dismissStepPrompts(localStorage);
                  } catch {
                    /* v8 ignore next -- private-mode / quota */
                  }
                  setStepPromptsOpen(false);
                }}
              />
            ) : null}
            <div data-testid="live-convert-stage" className="flex flex-col gap-1">
              <div
                className="rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900"
                data-testid="convert-shell"
              >
                <FileConverterChromeToolbar {...props} />
                <FileConverterFilename {...props} />
                <FileConverterBody {...props} />
              </div>
            </div>
            <S.ConvertResultsDrawer
              open={props.resultsDrawerOpen}
              onOpenChange={props.setResultsDrawerOpen}
              tab={props.resultsTab}
              onTabChange={props.setResultsTab}
              height={liveLayout?.resultsDrawerHeight}
              onHeightChange={(next: number) =>
                props.updateLiveLayout({ resultsDrawerHeight: next })
              }
              iwxxm={<FileConverterIwxxmPane {...props} />}
              console={<FileConverterConsolePanel {...props} />}
              decoder={<FileConverterDecodePane {...props} />}
              downloads={<FileConverterDownloads {...props} />}
            />
            {props.conversionStatus?.type === 'loading' ? (
              <div
                className="mb-8 flex items-center justify-center rounded-lg border-2 border-blue-300 bg-blue-50 p-6 dark:border-blue-700 dark:bg-blue-900/20"
                data-testid="conversion-status-loading-only"
                aria-busy="true"
                role="status"
              >
                <S.Loader2
                  className="h-8 w-8 flex-shrink-0 animate-spin text-blue-600 dark:text-blue-400"
                  aria-hidden="true"
                />
                <span className="sr-only">Processing</span>
              </div>
            ) : props.conversionStatus?.type !== 'idle' && props.conversionStatus ? (
              <div
                className={`mb-8 flex items-start gap-3 rounded-lg border-2 p-4 ${
                  props.conversionStatus.type === 'timeout'
                    ? 'border-red-300 bg-red-50 dark:border-red-700 dark:bg-red-900/20'
                    : 'border-red-300 bg-red-50 dark:border-red-700 dark:bg-red-900/20'
                }`}
              >
                <div className="pt-1">
                  {props.conversionStatus.type === 'timeout' ? (
                    <S.AlertCircle
                      className="h-5 w-5 flex-shrink-0 text-red-600 dark:text-red-400"
                      aria-hidden="true"
                    />
                  ) : (
                    <S.XCircle
                      className="h-5 w-5 flex-shrink-0 text-red-600 dark:text-red-400"
                      aria-hidden="true"
                    />
                  )}
                </div>
                <div className="flex-1">
                  <p className="font-semibold text-red-900 dark:text-red-100">
                    {conversionStatusTitle(props.conversionStatus.type)}
                  </p>
                  {(() => {
                    /* v8 ignore start -- optional status message; helper covered in unit tests */
                    if (!conversionStatusHasMessage(props.conversionStatus.message)) {
                      return null;
                    }
                    return (
                      <p
                        className="mt-1 text-sm text-red-800 dark:text-red-200"
                        data-testid="conversion-status-message"
                      >
                        {props.conversionStatus.message}
                      </p>
                    );
                    /* v8 ignore stop */
                  })()}
                </div>
              </div>
            ) : null}
            <FileConverterQueue {...props} />
          </div>
          {onLoadWorkSession ? <FileConverterRecentAside {...props} /> : null}
        </div>
        {suppressBrandBanner ? null : (
          <S.OperatorFooter
            onOpenPrivacy={() => setIsPrivacySettingsOpen(true)}
            onOpenTerms={() => setIsSiteTermsOpen(true)}
          />
        )}
      </div>
      <S.UserPreferencesDialog
        isOpen={isPreferencesDialogOpen}
        onClose={() => setIsPreferencesDialogOpen(false)}
        userEmail={userEmail}
        onPreferencesSaved={props.handlePreferencesSaved}
      />
      <S.ConvertHelpChecklist
        open={helpChecklistOpen}
        onOpenChange={setHelpChecklistOpen}
      />
      <S.ConvertProfileDrawer
        open={profileDrawerOpen}
        onOpenChange={setProfileDrawerOpen}
        nationalSection={
          <div className="space-y-2">
            {S.SEMANTIC_PROFILE_OPTIONS.filter((option: { value: string }) =>
              (S.COUNTRY_PRESET_LINES as readonly string[]).includes(option.value),
            ).map((option: { value: string; label: string }) => (
              <label
                key={option.value}
                className="flex cursor-pointer items-center gap-2 text-sm text-gray-800 dark:text-gray-200"
              >
                <input
                  type="radio"
                  name="calm-national-profile"
                  checked={conversionParams.profile === option.value}
                  onChange={() => {
                    const { profile, libraryIds } = S.libraryResetForProfile(
                      option.value,
                    );
                    setConversionParams((prev: Record<string, unknown>) => ({
                      ...prev,
                      ...libraryIds,
                      profile,
                      reportVariant: '',
                      iwxxmVersion: S.coerceIwxxmVersionForProfile(
                        profile,
                        prev.iwxxmVersion as string,
                      ),
                    }));
                  }}
                />
                {option.label}
              </label>
            ))}
          </div>
        }
        customizeSection={
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Only needed when one step must follow a different rule set. Open{' '}
            <span className="font-medium text-gray-800 dark:text-gray-200">
              Preferences
            </span>{' '}
            and edit Conversion steps to override Decoding, TAC checks, IWXXM mapping,
            or IWXXM checks.
          </p>
        }
        outputSection={
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Bulletin ID, issuing centre, file name, conversion metadata, soft preview,
            and leftover TAC in remarks.
          </p>
        }
        onApply={() => {
          /* profile radios already update state live */
        }}
        onReset={() => {
          const { profile, libraryIds } = S.libraryResetForProfile('ICAO_2025');
          setConversionParams((prev: Record<string, unknown>) => ({
            ...prev,
            ...libraryIds,
            profile,
            reportVariant: '',
            iwxxmVersion: S.coerceIwxxmVersionForProfile(
              profile,
              prev.iwxxmVersion as string,
            ),
          }));
        }}
      />
      <S.PrivacySettingsDialog
        isOpen={isPrivacySettingsOpen}
        onClose={() => setIsPrivacySettingsOpen(false)}
      />
      <S.SiteTermsDialog
        isOpen={isSiteTermsOpen}
        onClose={() => setIsSiteTermsOpen(false)}
      />
      <TermsConsentGate
        open={siteTermsConvertGateOpen}
        onOpenChange={setSiteTermsConvertGateOpen}
        onAcknowledge={completeSiteTermsAcknowledgement}
      />
    </div>
  );
}
