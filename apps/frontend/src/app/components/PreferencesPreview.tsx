/**
 * Preferences side panel: a live preview of the draft (status tags, the
 * pass strip, body text, report text, map legend) and the Save panel.
 * [Corpus: fr FR-099] [Corpus: ui-style §Themes and display preferences]
 */

import { previewSizes, type PreferencesDraft } from '@/utils/preferencesDraft';
import { Button } from './ui/button';

/** Status tags in the preview: shape, word, colour role. */
const PREVIEW_TAGS = [
  { icon: '✓', word: 'Passed', role: 'success' },
  { icon: '▲', word: 'Check', role: 'warning' },
  { icon: '✕', word: 'Failed', role: 'error' },
  { icon: 'i', word: 'Info', role: 'info' },
] as const;

/**
 * Props for {@link PreferencesAside}.
 * @example
 * const _ = true;
 */
export interface PreferencesAsideProps {
  draft: PreferencesDraft;
  dirty: boolean;
  onSave: () => void;
  onReset: () => void;
  saving: boolean;
  /** Line after a save, or null. */
  savedNote: string | null;
}

/**
 * Preview and save.
 *
 * @param props - See {@link PreferencesAsideProps}
 * @example
 * const _ = true;
 */
export function PreferencesAside(props: PreferencesAsideProps) {
  const size = previewSizes(props.draft);
  return (
    <aside aria-label="Preview and save" className="pg-side">
      <div
        className="pg-panel pg-card"
        data-cv={props.draft.display.colourVision}
        data-testid="prefs-preview"
      >
        <span className="pg-lbl pg-m0">Preview</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {PREVIEW_TAGS.map((tag) => (
            <span
              key={tag.word}
              className="pg-tag"
              style={{
                height: 'auto',
                minHeight: 24,
                padding: '2px 8px',
                fontSize: `${size.small}px`,
                background: `var(--${tag.role}-surface)`,
                color: `var(--${tag.role}-text)`,
                border: `1px solid var(--${tag.role}-solid)`,
              }}
            >
              <span aria-hidden="true">{tag.icon}</span>
              {tag.word}
            </span>
          ))}
        </div>
        <div className="pg-strip" style={{ fontSize: `${size.big}px` }}>
          Passed — IWXXM ready to send
        </div>
        <p className="pg-m0" style={{ fontSize: `${size.text}px`, lineHeight: 1.5 }}>
          Errors block conversion. Every note <a href="#preview">links to its rule</a>.
        </p>
        <p
          className="pg-preview-tac pg-mono"
          style={{ fontSize: `${size.tac}px` }}
          data-testid="prefs-preview-tac"
        >
          METAR TTPP 111800Z 09012KT 9999 FEW022 31/24 Q1013 NOSIG=
        </p>
        <div className="pg-legend" style={{ fontSize: `${size.small}px` }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span
              aria-hidden="true"
              className="pg-dot"
              style={{ background: 'var(--success-solid)' }}
            />
            On target
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span
              aria-hidden="true"
              style={{
                width: 12,
                height: 12,
                background: 'var(--error-solid)',
                clipPath: 'polygon(50% 0, 100% 100%, 0 100%)',
              }}
            />
            Below target
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span
              aria-hidden="true"
              className="pg-dot"
              style={{
                boxSizing: 'border-box',
                border: '2px solid var(--muted-foreground)',
                background: 'var(--card)',
              }}
            />
            No data
          </span>
        </div>
      </div>
      <div className="pg-panel pg-card">
        <span
          className={`pg-tag ${props.dirty ? 'pg-tag--dirty' : 'pg-tag--neutral'}`}
          style={{ alignSelf: 'flex-start' }}
          role="status"
          data-testid="prefs-dirty"
        >
          {props.dirty ? 'Unsaved changes' : 'No unsaved changes'}
        </span>
        <p className="pg-secondary pg-m0">
          {props.savedNote ?? 'Preferences apply on this device when you save.'}
        </p>
        <Button
          type="button"
          disabled={props.saving}
          data-testid="prefs-save"
          onClick={props.onSave}
        >
          Save
        </Button>
        <Button
          type="button"
          variant="outline"
          className="pg-btn-plain"
          data-testid="prefs-reset"
          onClick={props.onReset}
        >
          Reset to defaults
        </Button>
      </div>
    </aside>
  );
}
