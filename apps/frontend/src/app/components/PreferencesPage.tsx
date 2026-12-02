/* eslint-disable react-refresh/only-export-components -- helpers shared with PreferencesPage tests */
/**
 * Preferences shell page — Account & display + Conversion steps library pickers.
 *
 * [Corpus: product] F7 / F22 / F31 · EV-ui-nav-prefs-eval SPEC-2
 */

import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { Button } from './ui/button';
import { LibraryPickersBar, type LibraryPickerValues } from './LibraryPickersBar';
import {
  PREFERENCES_STORAGE_KEY,
  UserPreferencesAccountSection,
} from './UserPreferencesDialog';
import { CircleHelp } from 'lucide-react';
import {
  CONVERT_RESET_WMO_LIBRARY_DEFAULTS,
  CONVERT_RESET_WMO_LIBRARY_DEFAULTS_HELP,
} from '@/utils/conversionProfilesCopy';
import { coerceIwxxmProfile } from '@/utils/semanticProfile';
import { libraryIdsForNationalLine } from '@/utils/libraryIds';
import {
  defaultWmoLibraryDefaultsSync,
  readWmoLibraryDefaultsSync,
  resetWmoLibraryDefaultsSync,
  writeWmoLibraryDefaultsSync,
  type WmoLibraryDefaultsSync,
} from '@/utils/wmoLibraryDefaultsSync';
import { shellFrameClass, useLiveConvertLayout } from '@/utils/liveConvertLayout';
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip';

/**
 * Props for the Preferences shell page.
 * @example
 * const _ = true;
 */
export type PreferencesPageProps = {
  userEmail?: string;
  onOpenConvert?: () => void;
  onOpenCatalog?: (family: 'conversion' | 'lint' | 'iwxxm' | 'decoding') => void;
  onPreferencesSaved?: () => void;
};

/**
 * Seed library picker values from WMO sync or ICAO defaults.
 * @example
 * const _ = true;
 */
export function initialLibraryValuesFromStorage(): {
  profile: string;
  values: LibraryPickerValues;
} {
  const sync = readWmoLibraryDefaultsSync() ?? defaultWmoLibraryDefaultsSync();
  return {
    profile: sync.profile,
    values: { ...sync.libraryIds },
  };
}

/**
 * Persist library step ids so Convert picks them up via WMO sync + prefs merge.
 * @example
 * const _ = true;
 */
export function persistConversionStepLibraries(sync: WmoLibraryDefaultsSync): void {
  writeWmoLibraryDefaultsSync(sync);
  try {
    let prior: Record<string, unknown> = {};
    try {
      prior = JSON.parse(
        localStorage.getItem(PREFERENCES_STORAGE_KEY) || '{}',
      ) as Record<string, unknown>;
    } catch {
      prior = {};
    }
    localStorage.setItem(
      PREFERENCES_STORAGE_KEY,
      JSON.stringify({
        ...prior,
        profile: sync.profile,
        ...sync.libraryIds,
      }),
    );
  } catch {
    // localStorage may be unavailable; WMO sync write already attempted
  }
}

/**
 * Preferences shell page with Account & display and Conversion steps.
 * @example
 * const _ = true;
 */
export function PreferencesPage({
  userEmail = 'Guest',
  onOpenConvert,
  onOpenCatalog,
  onPreferencesSaved,
}: PreferencesPageProps) {
  const { layout } = useLiveConvertLayout();
  const frame = shellFrameClass(layout.span);
  const seeded = initialLibraryValuesFromStorage();
  const [profile, setProfile] = useState(seeded.profile);
  const [libraryValues, setLibraryValues] = useState<LibraryPickerValues>(
    seeded.values,
  );

  const applySync = useCallback((sync: WmoLibraryDefaultsSync) => {
    setProfile(sync.profile);
    setLibraryValues({ ...sync.libraryIds });
  }, []);

  const handleLibraryChange = useCallback(
    (next: LibraryPickerValues, conversionEngineProfileId?: string) => {
      const nextProfile = conversionEngineProfileId
        ? coerceIwxxmProfile(conversionEngineProfileId)
        : coerceIwxxmProfile(profile);
      const sync: WmoLibraryDefaultsSync = {
        profile: nextProfile,
        libraryIds: {
          ...next,
          // Keep dissemination aligned with national line when conversion changes.
          disseminationLibraryId:
            next.disseminationLibraryId ||
            libraryIdsForNationalLine(nextProfile).disseminationLibraryId,
        },
      };
      try {
        persistConversionStepLibraries(sync);
        applySync(sync);
        toast.success('Conversion steps updated');
      } catch {
        toast.error('Failed to save conversion steps');
      }
    },
    [applySync, profile],
  );

  const handleResetLibraries = useCallback(() => {
    try {
      const sync = resetWmoLibraryDefaultsSync();
      persistConversionStepLibraries(sync);
      applySync(sync);
      toast.success('Conversion steps reset to WMO defaults');
    } catch {
      toast.error('Failed to reset conversion steps');
    }
  }, [applySync]);

  return (
    <main
      className={`mx-auto w-full space-y-8 px-4 py-6 ${frame}`}
      data-testid="preferences-page"
      aria-labelledby="preferences-page-title"
    >
      <header className="space-y-1">
        <h1
          id="preferences-page-title"
          className="text-xl font-semibold text-gray-900 dark:text-gray-50"
        >
          Preferences
        </h1>
        <p className="text-sm text-gray-600 dark:text-gray-300">
          Display settings and the libraries Convert uses for each step.
        </p>
      </header>

      <section
        className="space-y-3 rounded-md border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900"
        data-testid="preferences-account-display"
        aria-labelledby="preferences-account-heading"
      >
        <h2
          id="preferences-account-heading"
          className="text-lg font-medium text-gray-900 dark:text-gray-50"
        >
          Account &amp; display
        </h2>
        <UserPreferencesAccountSection
          userEmail={userEmail}
          onPreferencesSaved={onPreferencesSaved}
          intro="Adjust your display name, output file extension, and glossary tips."
          resetPlacement="actions"
        />
      </section>

      <section
        className="space-y-3 rounded-md border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900"
        data-testid="preferences-conversion-steps"
        aria-labelledby="preferences-conversion-steps-heading"
      >
        <h2
          id="preferences-conversion-steps-heading"
          className="text-lg font-medium text-gray-900 dark:text-gray-50"
        >
          Conversion steps
        </h2>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          These libraries drive Decoding, TAC checks, IWXXM checks, and conversion on
          Convert.
        </p>
        <LibraryPickersBar
          values={libraryValues}
          onChange={handleLibraryChange}
          onOpenCatalog={onOpenCatalog}
        />
        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-testid="reset-wmo-library-defaults"
            className="text-xs text-gray-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
            onClick={handleResetLibraries}
          >
            {CONVERT_RESET_WMO_LIBRARY_DEFAULTS}
          </Button>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                className="inline-flex h-6 w-6 items-center justify-center rounded text-gray-500 hover:text-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-gray-400 dark:hover:text-gray-100"
                aria-label="About reset to WMO defaults"
                data-testid="reset-wmo-library-defaults-help"
              >
                <CircleHelp className="h-3.5 w-3.5" aria-hidden />
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-xs text-balance">
              {CONVERT_RESET_WMO_LIBRARY_DEFAULTS_HELP}
            </TooltipContent>
          </Tooltip>
        </div>
      </section>

      {onOpenConvert ? (
        <div className="pt-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="preferences-open-convert"
            onClick={onOpenConvert}
          >
            Open Convert
          </Button>
        </div>
      ) : null}
    </main>
  );
}
