/**
 * Convert-local brand banner adapter (standalone FileConverter / tests).
 * Shell chrome prefers {@link ShellBrandBanner} under AppShellNav.
 *
 * [Corpus: ui-style UX-2026-12-02-prefs-banner-cog]
 */
import type { FileConverterViewProps } from './FileConverterViewProps';
import { ShellBrandBanner } from './ShellBrandBanner';

/**
 * FileConverterHeader — maps workbench props onto the shared brand banner.
 * @example
 * const _ = true;
 */
export function FileConverterHeader(props: FileConverterViewProps) {
  return (
    <ShellBrandBanner
      onOpenPreferences={props.onOpenPreferences}
      onOpenPreferencesDialog={() => props.setIsPreferencesDialogOpen(true)}
      onOpenHelp={() => props.setHelpChecklistOpen(true)}
      isGuest={Boolean(props.isGuest)}
      onRequestLogin={props.onRequestLogin}
      onLogout={async () => {
        await props.onLogout?.();
      }}
    />
  );
}
