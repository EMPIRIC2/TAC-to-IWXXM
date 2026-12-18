/**
 * Preferences: Appearance, Accessibility, Time, Converting, Beta features,
 * Dissemination (while Beta is on), and Your data, with a live preview.
 * Changes apply when the operator saves; Reset puts the defaults in.
 * [Corpus: fr FR-099 FR-083] [Corpus: tech-spec TR-10]
 * [Corpus: ui-style §Themes and display preferences]
 */

import { useTheme } from 'next-themes';
import { useEffect, useState } from 'react';

import type { AppView } from '@/utils/appRoutes';
import {
  defaultDraft,
  draftsDiffer,
  newerAccountDraft,
  PREFS_OPEN_SECTION_KEY,
  pushDraftToAccount,
  savedDraft,
  storeDraft,
  type PreferencesDraft,
} from '@/utils/preferencesDraft';
import { trackUsage } from '@/utils/usageAnalytics';
import { PageHead } from './page/PageParts';
import { useSingleOpen } from '@/hooks/useSingleOpen';
import { PreferencesAside } from './PreferencesPreview';
import { PreferencesDataSection } from './PreferencesData';
import {
  AccessibilitySection,
  AppearanceSection,
  BetaSection,
  ConvertingSection,
  DisseminationSection,
  TimeSection,
  type PrefsSectionId,
} from './PreferencesSections';
import { ShellLink } from './ShellLink';

/**
 * Props for {@link PreferencesPage}.
 * @example
 * const _ = true;
 */
export interface PreferencesPageProps {
  onNavigate: (view: AppView) => void;
  /** Signed in: settings are kept in the account too. */
  signedIn: boolean;
  /** Bearer token for the export when signed in. */
  accessToken?: string;
}

/**
 * Section to open first: the one another page asked for, else Accessibility.
 */
function initialSection(): PrefsSectionId {
  try {
    const asked = sessionStorage.getItem(PREFS_OPEN_SECTION_KEY);
    sessionStorage.removeItem(PREFS_OPEN_SECTION_KEY);
    return asked === 'b' ? 'b' : 'x';
  } catch {
    return 'x';
  }
}

/**
 * Preferences page.
 *
 * @param props - See {@link PreferencesPageProps}
 * @example
 * const _ = true;
 */
export function PreferencesPage({
  onNavigate,
  signedIn,
  accessToken,
}: PreferencesPageProps) {
  const { theme, setTheme } = useTheme();
  const [saved, setSaved] = useState<PreferencesDraft>(() => savedDraft(theme));
  const [draft, setDraft] = useState<PreferencesDraft>(saved);
  const [open, toggle] = useSingleOpen<PrefsSectionId>(initialSection());
  const [saving, setSaving] = useState(false);
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const dirty = draftsDiffer(draft, saved);

  useEffect(() => {
    if (!signedIn) {
      return undefined;
    }
    let live = true;
    void newerAccountDraft().then((remote) => {
      if (live && remote) {
        setSaved(remote);
        setDraft(remote);
        setTheme(remote.theme);
        storeDraft(remote);
      }
    });
    return () => {
      live = false;
    };
  }, [signedIn, setTheme]);

  const change = (next: PreferencesDraft) => {
    setDraft(next);
    setSavedNote(null);
  };

  const save = async () => {
    setSaving(true);
    const stored = storeDraft(draft);
    setTheme(stored.theme);
    setSaved(stored);
    setDraft(stored);
    trackUsage('preference_saved', '/preferences');
    const synced = signedIn ? await pushDraftToAccount(stored) : false;
    setSavedNote(
      signedIn && !synced
        ? 'Saved on this device. Your account copy could not be updated; it will be on the next save.'
        : 'Saved. Preferences now apply on this device.',
    );
    setSaving(false);
  };

  const sectionProps = { draft, onChange: change, open, onToggle: toggle };
  return (
    <main
      className="pg"
      data-testid="preferences-page"
      aria-labelledby="preferences-page-title"
    >
      <PageHead
        titleId="preferences-page-title"
        title="Preferences"
        crumb={
          <>
            <ShellLink view="profile" onNavigate={onNavigate}>
              Profile
            </ShellLink>{' '}
            <span className="pg-crumb-sep" aria-hidden="true">
              /
            </span>{' '}
            <span className="pg-crumb-here">Preferences</span>
          </>
        }
        sub={
          signedIn ? (
            'Saved on this device and in your account'
          ) : (
            <>
              Saved on this device ·{' '}
              <ShellLink
                view="login"
                onNavigate={onNavigate}
                data-testid="prefs-sign-in"
              >
                Sign in to sync
              </ShellLink>
            </>
          )
        }
      />
      <div className="pg-cols">
        <div className="pg-maincol pg-stack">
          <AppearanceSection {...sectionProps} />
          <AccessibilitySection {...sectionProps} />
          <TimeSection {...sectionProps} />
          <ConvertingSection {...sectionProps} />
          <BetaSection {...sectionProps} />
          {draft.display.showBeta ? (
            <DisseminationSection
              {...sectionProps}
              stationDefaultsLink={
                <ShellLink view="dissemination" onNavigate={onNavigate}>
                  Station defaults for bulletin headings
                </ShellLink>
              }
            />
          ) : null}
          <PreferencesDataSection
            open={open === 'y'}
            onToggle={() => toggle('y')}
            signedIn={signedIn}
            accessToken={accessToken}
            onNavigate={onNavigate}
          />
        </div>
        <PreferencesAside
          draft={draft}
          dirty={dirty}
          saving={saving}
          savedNote={savedNote}
          onSave={() => void save()}
          onReset={() => change(defaultDraft())}
        />
      </div>
    </main>
  );
}
