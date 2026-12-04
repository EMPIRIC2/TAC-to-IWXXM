/* eslint-disable react-refresh/only-export-components */
import { useState, useEffect, useCallback, useRef } from 'react';
import { Button } from './ui/button';
import { Label } from './ui/label';
import { Input } from './ui/input';
import { Card } from './ui/card';
import { Settings, Loader2, CheckCircle, AlertCircle, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { notifyGlossaryPrefsChanged } from './glossary/GlossaryScope';

interface UserPreferencesDialogProps {
  isOpen: boolean;
  onClose: () => void;
  userEmail: string;
  onPreferencesSaved?: () => void;
}

/**
 * Slim prefs (EV-040 + F38 glossary hover).
 * @example
 * const _ = true;
 */
export interface UserPreferences {
  displayName: string;
  email: string;
  outputFileExtension: string;
  /** When false, Annex 3 glossary hover tips are off (default ON). */
  glossaryHoverEnabled: boolean;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  displayName: '',
  email: '',
  outputFileExtension: '.xml',
  glossaryHoverEnabled: true,
};

export const PREFERENCES_STORAGE_KEY = 'metar_converter_preferences';

export const EXTENSION_OPTIONS = ['.xml', '.iwxxm', '.txt'] as const;

/**
 * True when the output extension is one of the allowed values.
 * @example
 * const _ = true;
 */
export function isValidOutputExtension(ext: string): boolean {
  return (EXTENSION_OPTIONS as readonly string[]).includes(ext);
}

/**
 * Local-part before @ (empty when missing) — exported for unit coverage.
 * @example
 * const _ = true;
 */
export function emailLocalPart(email: string): string {
  return email.split('@')[0] || '';
}

/**
 * Loading spinner body — extracted for unit coverage without async paint races.
 * @example
 * const _ = true;
 */
export function PreferencesLoadingBody() {
  return (
    <div className="flex items-center justify-center py-12">
      <Loader2 className="w-8 h-8 animate-spin text-blue-500" aria-hidden="true" />
      <span className="ml-3 text-gray-600 dark:text-gray-300">
        Loading preferences...
      </span>
    </div>
  );
}

/**
 * Whether Reset / header actions should be disabled.
 * @example
 * const _ = true;
 */
export function prefsControlsDisabled(isLoading: boolean, isSaving: boolean): boolean {
  return isLoading || isSaving;
}

/**
 * Saving button label — extracted for unit coverage.
 * @example
 * const _ = true;
 */
export function PreferencesSaveLabel({ isSaving }: { isSaving: boolean }) {
  if (isSaving) {
    return (
      <>
        <Loader2 className="w-4 h-4 mr-2 animate-spin" aria-hidden="true" />
        Saving…
      </>
    );
  }
  return <>Save preferences</>;
}

type AccountSectionProps = {
  userEmail: string;
  onPreferencesSaved?: () => void;
  /** Show Cancel (dialog). Page omits Cancel. */
  showCancel?: boolean;
  onCancel?: () => void;
  /** Intro copy under the section. */
  intro?: string;
  /** When true, render Reset in the section footer area only (page). */
  resetPlacement?: 'header' | 'actions';
};

/**
 * Build account prefs from localStorage (or defaults).
 * @example
 * const _ = true;
 */
function preferencesFromStorage(userEmail: string): UserPreferences {
  const fallback: UserPreferences = {
    ...DEFAULT_PREFERENCES,
    email: userEmail,
    displayName: emailLocalPart(userEmail),
  };
  try {
    const stored = localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (!stored) {
      return fallback;
    }
    const parsed = JSON.parse(stored) as Partial<UserPreferences>;
    return {
      ...DEFAULT_PREFERENCES,
      displayName:
        typeof parsed.displayName === 'string'
          ? parsed.displayName
          : emailLocalPart(userEmail),
      outputFileExtension:
        typeof parsed.outputFileExtension === 'string'
          ? parsed.outputFileExtension
          : DEFAULT_PREFERENCES.outputFileExtension,
      glossaryHoverEnabled: parsed.glossaryHoverEnabled !== false,
      email: userEmail,
    };
  } catch (error) {
    console.error('Load preferences error:', error);
    toast.error('Failed to load preferences');
    return fallback;
  }
}

/**
 * Merge account fields into localStorage prefs blob.
 * @example
 * const _ = true;
 */
function writeAccountPreferences(userEmail: string, prefs: UserPreferences): void {
  let prior: Record<string, unknown> = {};
  try {
    prior = JSON.parse(localStorage.getItem(PREFERENCES_STORAGE_KEY) || '{}') as Record<
      string,
      unknown
    >;
  } catch {
    prior = {};
  }
  localStorage.setItem(
    PREFERENCES_STORAGE_KEY,
    JSON.stringify({
      ...prior,
      displayName: prefs.displayName,
      email: userEmail,
      outputFileExtension: prefs.outputFileExtension,
      glossaryHoverEnabled: prefs.glossaryHoverEnabled,
    }),
  );
}

/* eslint-disable complexity -- shared prefs form; helpers extract storage I/O */
/**
 * Account & display preference fields — shared by dialog and Preferences page.
 * Form branching (load/save/reset/validation UI) exceeds the default complexity cap.
 * @example
 * const _ = true;
 */
export function UserPreferencesAccountSection({
  userEmail,
  onPreferencesSaved,
  showCancel = false,
  onCancel,
  intro = 'Adjust your display name, output file extension, and glossary tips.',
  resetPlacement = 'header',
}: AccountSectionProps) {
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [extensionError, setExtensionError] = useState<string | null>(null);
  const saveStatusResetRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (saveStatusResetRef.current !== null) {
        clearTimeout(saveStatusResetRef.current);
        saveStatusResetRef.current = null;
      }
    };
  }, []);

  const loadPreferences = useCallback(() => {
    setIsLoading(true);
    setPreferences(preferencesFromStorage(userEmail));
    setIsLoading(false);
  }, [userEmail]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load preferences on mount
    loadPreferences();
  }, [loadPreferences]);

  const handleSave = () => {
    const prefs = preferences as UserPreferences;
    setExtensionError(null);
    if (!isValidOutputExtension(prefs.outputFileExtension)) {
      setExtensionError('Choose .xml, .iwxxm, or .txt.');
      setSaveStatus('error');
      toast.error('Invalid output file extension');
      return;
    }
    setIsSaving(true);
    setSaveStatus('idle');
    try {
      writeAccountPreferences(userEmail, prefs);
      notifyGlossaryPrefsChanged();
      setSaveStatus('success');
      toast.success('Preferences saved successfully');
      if (saveStatusResetRef.current !== null) {
        clearTimeout(saveStatusResetRef.current);
      }
      saveStatusResetRef.current = setTimeout(() => {
        saveStatusResetRef.current = null;
        setSaveStatus('idle');
      }, 2000);
      onPreferencesSaved?.();
    } catch (error) {
      console.error('Save preferences error:', error);
      setSaveStatus('error');
      toast.error('Failed to save preferences');
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    if (!confirm('Are you sure you want to reset all preferences to defaults?')) {
      return;
    }
    try {
      const resetPrefs = {
        ...DEFAULT_PREFERENCES,
        email: userEmail,
        displayName: emailLocalPart(userEmail),
      };
      localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(resetPrefs));
      notifyGlossaryPrefsChanged();
      setPreferences(resetPrefs);
      setExtensionError(null);
      toast.success('Preferences reset to defaults');
      onPreferencesSaved?.();
    } catch (error) {
      console.error('Reset preferences error:', error);
      toast.error('Failed to reset preferences');
    }
  };

  const resetButton = (
    <Button
      variant="outline"
      size="sm"
      onClick={handleReset}
      disabled={prefsControlsDisabled(isLoading, isSaving)}
      className="bg-transparent dark:bg-transparent dark:text-white"
      aria-label="Reset preferences to defaults"
      data-testid="preferences-reset-defaults"
    >
      <RotateCcw className="w-4 h-4 mr-2" aria-hidden="true" />
      Reset to Defaults
    </Button>
  );

  if (isLoading || !preferences) {
    return <PreferencesLoadingBody />;
  }

  return (
    <div className="space-y-6" data-testid="preferences-account-section">
      {resetPlacement === 'header' ? (
        <div className="flex justify-end">{resetButton}</div>
      ) : null}
      <p className="text-sm text-gray-600 dark:text-gray-400">{intro}</p>
      <div>
        <Label htmlFor="display-name" className="dark:text-white">
          Display / output name
        </Label>
        <Input
          id="display-name"
          value={preferences.displayName}
          onChange={(e) =>
            setPreferences({ ...preferences, displayName: e.target.value })
          }
          className="dark:bg-gray-700 dark:text-white dark:border-gray-600"
          data-testid="preferences-display-name"
        />
      </div>
      <div>
        <Label htmlFor="output-extension" className="dark:text-white">
          Output file extension
        </Label>
        <select
          id="output-extension"
          aria-label="Output file extension"
          value={
            isValidOutputExtension(preferences.outputFileExtension)
              ? preferences.outputFileExtension
              : ''
          }
          onChange={(e) => {
            setExtensionError(null);
            setPreferences({
              ...preferences,
              outputFileExtension: e.target.value,
            });
          }}
          className="mt-1 w-full appearance-none rounded-md border border-gray-300 bg-white bg-[length:1rem] bg-[position:calc(100%-0.85rem)_center] bg-no-repeat px-3 py-2 pr-9 text-sm dark:border-gray-600 dark:bg-gray-700 dark:text-white"
          style={{
            backgroundImage:
              "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%236b7280' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E\")",
          }}
          data-testid="preferences-output-extension"
        >
          {!isValidOutputExtension(preferences.outputFileExtension) ? (
            <option value="" disabled>
              Invalid extension — choose one
            </option>
          ) : null}
          {EXTENSION_OPTIONS.map((ext) => (
            <option key={ext} value={ext}>
              {ext}
            </option>
          ))}
        </select>
        {extensionError ? (
          <p
            className="mt-1 text-sm text-red-700 dark:text-red-400"
            data-testid="preferences-extension-error"
          >
            {extensionError}
          </p>
        ) : null}
      </div>

      <div className="flex items-start gap-2">
        <input
          id="glossary-hover-enabled"
          type="checkbox"
          className="mt-1"
          checked={preferences.glossaryHoverEnabled}
          onChange={(e) =>
            setPreferences({
              ...preferences,
              glossaryHoverEnabled: e.target.checked,
            })
          }
          data-testid="glossary-hover-enabled"
        />
        <Label htmlFor="glossary-hover-enabled" className="dark:text-white">
          Show glossary tips on hover
          <span className="mt-1 block text-xs font-normal text-gray-500 dark:text-gray-400">
            After a short pause on underlined terms, the app shows a short tip with a
            link to the Glossary. Clear this option if you want plain text.
          </span>
        </Label>
      </div>

      {saveStatus === 'success' && (
        <div
          className="flex items-center gap-2 text-sm text-green-700 dark:text-green-400"
          data-testid="preferences-save-success"
        >
          <CheckCircle className="w-4 h-4" aria-hidden="true" />
          Preferences saved successfully
        </div>
      )}
      {saveStatus === 'error' && (
        <div
          className="flex items-center gap-2 text-sm text-red-700 dark:text-red-400"
          data-testid="preferences-save-error"
        >
          <AlertCircle className="w-4 h-4" aria-hidden="true" />
          Failed to save preferences. Please try again.
        </div>
      )}

      <div className="flex flex-wrap justify-end gap-2 pt-2">
        {resetPlacement === 'actions' ? resetButton : null}
        {showCancel ? (
          <Button variant="outline" onClick={onCancel} disabled={isSaving}>
            Cancel
          </Button>
        ) : null}
        <Button onClick={handleSave} disabled={isSaving} data-testid="preferences-save">
          <PreferencesSaveLabel isSaving={isSaving} />
        </Button>
      </div>
    </div>
  );
}

/**
 * Modal dialog for display name and output file extension preferences.
 *
 * Persists slim user prefs to local storage. Prefer the Preferences shell page;
 * this dialog remains a thin shared-body wrapper for tests and fallback.
 * @example
 * const _ = true;
 */
export function UserPreferencesDialog({
  isOpen,
  onClose,
  userEmail,
  onPreferencesSaved,
}: UserPreferencesDialogProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="preferences-dialog-title"
    >
      <Card
        data-testid="preferences-dialog-panel"
        className="bg-white dark:bg-gray-800 dark:border-blue-400/50 p-6 max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <Settings
              className="w-6 h-6 text-blue-500 dark:text-blue-400"
              aria-hidden="true"
            />
            <h2
              id="preferences-dialog-title"
              className="text-2xl font-semibold text-gray-900 dark:text-white"
            >
              User Preferences
            </h2>
          </div>
        </div>

        <UserPreferencesAccountSection
          userEmail={userEmail}
          onPreferencesSaved={onPreferencesSaved}
          showCancel
          onCancel={onClose}
          intro="Adjust your display name, output file extension, and glossary tips. Conversion options live on Preferences → Conversion steps."
          resetPlacement="header"
        />
      </Card>
    </div>
  );
}
