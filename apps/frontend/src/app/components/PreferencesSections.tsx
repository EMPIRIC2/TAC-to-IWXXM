/**
 * Preferences sections: Appearance, Accessibility, Time, Converting, Beta
 * features and Dissemination. Each edits the page draft.
 * [Corpus: fr FR-099 FR-083] [Corpus: ui-style §Themes and display preferences]
 */

import * as RadioGroupPrimitive from '@radix-ui/react-radio-group';
import * as ToggleGroupPrimitive from '@radix-ui/react-toggle-group';
import type { ChangeEvent, ReactNode } from 'react';

import {
  CHANNEL_OPTIONS,
  FORMAT_OPTIONS,
  REPORT_TYPE_OPTIONS,
  type AppPreferences,
} from '@/utils/appPreferences';
import {
  BETA_FEATURE_NOTES,
  COLOUR_VISION_OPTIONS,
  DISPLAY_COPY,
  TEXT_SIZE_OPTIONS,
  THEME_OPTIONS,
  type ColourVision,
  type DisplayPreferences,
} from '@/utils/displayPreferences';
import {
  accessibilityAnswer,
  appearanceAnswer,
  convertingAnswer,
  disseminationAnswer,
  type PreferencesDraft,
  type ThemeId,
} from '@/utils/preferencesDraft';
import { AccordionPanel } from './page/PageParts';
import { Switch } from './ui/switch';

/**
 * Section ids, in page order.
 * @example
 * const _ = true;
 */
export type PrefsSectionId = 'a' | 'x' | 't' | 'c' | 'b' | 'd' | 'y';

/**
 * Props every section takes.
 * @example
 * const _ = true;
 */
export interface SectionProps {
  draft: PreferencesDraft;
  onChange: (draft: PreferencesDraft) => void;
  open: PrefsSectionId | null;
  onToggle: (id: PrefsSectionId) => void;
}

/**
 * Checkbox row with a label and a hint.
 */
function CheckRow(props: {
  label: string;
  hint: string;
  checked: boolean;
  testId: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="pg-check">
      <input
        type="checkbox"
        checked={props.checked}
        data-testid={props.testId}
        onChange={(event: ChangeEvent<HTMLInputElement>) =>
          props.onChange(event.target.checked)
        }
      />
      <span>
        {props.label}
        <span className="pg-hint">{props.hint}</span>
      </span>
    </label>
  );
}

/**
 * Native select with a label.
 */
function SelectField(props: {
  id: string;
  label: string;
  value: string;
  options: readonly { id: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <label className="pg-lbl" htmlFor={props.id}>
        {props.label}
      </label>
      <select
        id={props.id}
        className="pg-in"
        value={props.value}
        data-testid={props.id}
        onChange={(event) => props.onChange(event.target.value)}
      >
        {props.options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/**
 * One section shell.
 */
function Section(
  props: SectionProps & {
    id: PrefsSectionId;
    label: string;
    answer: string;
    children: ReactNode;
  },
) {
  return (
    <AccordionPanel
      testId={`prefs-section-${props.id}`}
      label={props.label}
      answer={props.answer}
      open={props.open === props.id}
      onToggle={() => props.onToggle(props.id)}
    >
      <div className="pg-pbody">{props.children}</div>
    </AccordionPanel>
  );
}

/**
 * Appearance: theme.
 * @example
 * const _ = true;
 */
export function AppearanceSection(props: SectionProps) {
  const { draft, onChange } = props;
  return (
    <Section
      {...props}
      id="a"
      label="Appearance"
      answer={appearanceAnswer(draft.theme)}
    >
      <div role="radiogroup" aria-label={DISPLAY_COPY.theme} className="pg-opt-grid">
        {THEME_OPTIONS.map((option) => (
          <label key={option.id} className="pg-opt">
            <input
              type="radio"
              name="pref-theme"
              value={option.id}
              checked={draft.theme === option.id}
              data-testid={`pref-theme-${option.id}`}
              onChange={() => onChange({ ...draft, theme: option.id as ThemeId })}
            />
            {option.label}
          </label>
        ))}
      </div>
    </Section>
  );
}

/**
 * Accessibility: colour vision, text size, report text, links, motion.
 * @example
 * const _ = true;
 */
export function AccessibilitySection(props: SectionProps) {
  const { draft, onChange } = props;
  const setDisplay = (patch: Partial<DisplayPreferences>) =>
    onChange({ ...draft, display: { ...draft.display, ...patch } });
  return (
    <Section
      {...props}
      id="x"
      label="Accessibility"
      answer={accessibilityAnswer(draft.display)}
    >
      <div>
        <span className="pg-lbl" id="pref-cv-label">
          {DISPLAY_COPY.colourVision}
        </span>
        <RadioGroupPrimitive.Root
          aria-labelledby="pref-cv-label"
          className="pg-cv-grid"
          value={draft.display.colourVision}
          onValueChange={(value) => setDisplay({ colourVision: value as ColourVision })}
        >
          {COLOUR_VISION_OPTIONS.map((option) => (
            <RadioGroupPrimitive.Item
              key={option.id}
              value={option.id}
              className="pg-cv"
              data-testid={`pref-cv-${option.id}`}
            >
              <span className="pg-acc-text">
                <span style={{ display: 'block', fontWeight: 500 }}>
                  {option.label}
                </span>
                <span className="pg-hint">{option.hint}</span>
              </span>
              <span
                aria-hidden="true"
                data-cv={option.id}
                style={{ display: 'flex', gap: 2, flexShrink: 0 }}
              >
                <span className="pg-swatch bg-success-solid" />
                <span className="pg-swatch bg-warning-solid" />
                <span className="pg-swatch bg-error-solid" />
                <span className="pg-swatch border border-border bg-info-solid" />
              </span>
            </RadioGroupPrimitive.Item>
          ))}
        </RadioGroupPrimitive.Root>
        <span className="pg-hint" style={{ marginTop: 6 }}>
          {DISPLAY_COPY.colourVisionHint}
        </span>
      </div>
      <div>
        <span className="pg-lbl" id="pref-text-size-label">
          {DISPLAY_COPY.textSize}
        </span>
        <ToggleGroupPrimitive.Root
          type="single"
          aria-labelledby="pref-text-size-label"
          className="pg-seg-group"
          value={draft.display.textSize}
          onValueChange={(value) => {
            const option = TEXT_SIZE_OPTIONS.find((size) => size.id === value);
            if (option) {
              setDisplay({ textSize: option.id });
            }
          }}
        >
          {TEXT_SIZE_OPTIONS.map((option) => (
            <ToggleGroupPrimitive.Item
              key={option.id}
              value={option.id}
              className="pg-seg pg-size"
              data-testid={`pref-text-size-${option.id}`}
            >
              <span
                aria-hidden="true"
                style={{ fontSize: `${option.px}px`, fontWeight: 600 }}
              >
                Aa
              </span>
              {option.label}
            </ToggleGroupPrimitive.Item>
          ))}
        </ToggleGroupPrimitive.Root>
      </div>
      <CheckRow
        label={DISPLAY_COPY.largerReportText}
        hint={DISPLAY_COPY.largerReportTextHint}
        checked={draft.display.largerReportText}
        testId="pref-larger-report-text"
        onChange={(on) => setDisplay({ largerReportText: on })}
      />
      <CheckRow
        label={DISPLAY_COPY.underlineLinks}
        hint={DISPLAY_COPY.underlineLinksHint}
        checked={draft.display.underlineLinks}
        testId="pref-underline-links"
        onChange={(on) => setDisplay({ underlineLinks: on })}
      />
      <CheckRow
        label={DISPLAY_COPY.reduceMotion}
        hint={DISPLAY_COPY.reduceMotionHint}
        checked={draft.display.reduceMotion}
        testId="pref-reduce-motion"
        onChange={(on) => setDisplay({ reduceMotion: on })}
      />
      <CheckRow
        label="Glossary tips"
        hint="Explain aviation terms when you point at or focus them"
        checked={draft.app.glossaryTips}
        testId="pref-glossary-tips"
        onChange={(on) =>
          onChange({ ...draft, app: { ...draft.app, glossaryTips: on } })
        }
      />
    </Section>
  );
}

/**
 * Change app preferences in the draft.
 */
function appSetter(props: SectionProps) {
  return (patch: Partial<AppPreferences>) =>
    props.onChange({ ...props.draft, app: { ...props.draft.app, ...patch } });
}

/**
 * Time: local time beside UTC.
 * @example
 * const _ = true;
 */
export function TimeSection(props: SectionProps) {
  const setApp = appSetter(props);
  const on = props.draft.app.showLocalTime;
  return (
    <Section
      {...props}
      id="t"
      label="Time"
      answer={on ? 'UTC, with local time beside it.' : 'UTC only.'}
    >
      <CheckRow
        label="Show local time next to UTC"
        hint="For example 18:02 UTC (14:02 local)"
        checked={on}
        testId="pref-local-time"
        onChange={(next) => setApp({ showLocalTime: next })}
      />
    </Section>
  );
}

/**
 * Converting defaults.
 * @example
 * const _ = true;
 */
export function ConvertingSection(props: SectionProps & { stepsField?: ReactNode }) {
  const setApp = appSetter(props);
  const { app } = props.draft;
  return (
    <Section {...props} id="c" label="Converting" answer={convertingAnswer(app)}>
      <SelectField
        id="pref-report-type"
        label="Default report type"
        value={app.defaultReportType}
        options={REPORT_TYPE_OPTIONS}
        onChange={(value) =>
          setApp({ defaultReportType: value as AppPreferences['defaultReportType'] })
        }
      />
      <CheckRow
        label="Keep remarks"
        hint="Carry RMK groups into the IWXXM output"
        checked={app.keepRemarks}
        testId="pref-keep-remarks"
        onChange={(on) => setApp({ keepRemarks: on })}
      />
      <CheckRow
        label="Convert as soon as I paste"
        hint="Skip the Convert button when the report has no errors"
        checked={app.convertOnPaste}
        testId="pref-convert-on-paste"
        onChange={(on) => setApp({ convertOnPaste: on })}
      />
      <CheckRow
        label="Start results collapsed"
        hint="Show only the status and actions, and open details when needed"
        checked={app.startResultsCollapsed}
        testId="pref-results-collapsed"
        onChange={(on) => setApp({ startResultsCollapsed: on })}
      />
      <CheckRow
        label="Check the report while I type"
        hint="Run TAC checks and the decode as you type. Convert still checks everything."
        checked={app.liveValidation}
        testId="live-validation-toggle"
        onChange={(on) =>
          setApp({ liveValidation: on, liveIwxxm: on ? app.liveIwxxm : false })
        }
      />
      <CheckRow
        label="Show IWXXM while I type"
        hint="A preview of the IWXXM; it needs the checks while typing"
        checked={app.liveIwxxm}
        testId="live-iwxxm-toggle"
        onChange={(on) =>
          setApp({ liveIwxxm: on, liveValidation: on || app.liveValidation })
        }
      />
      <details className="pg-details pg-details--plain">
        <summary>Conversion steps</summary>
        <div className="pg-pbody">{props.stepsField}</div>
      </details>
    </Section>
  );
}

/**
 * Beta features switch and what it adds.
 * @example
 * const _ = true;
 */
export function BetaSection(props: SectionProps) {
  const on = props.draft.display.showBeta;
  return (
    <Section
      {...props}
      id="b"
      label={DISPLAY_COPY.betaHeading}
      answer={
        on
          ? 'On. Beta pages are in the menu.'
          : 'Off. Beta pages are hidden from the menu.'
      }
    >
      <div className="pg-switch-row">
        <div style={{ flex: '1 1 calc(260 * var(--px))', minWidth: 0 }}>
          <span id="pref-show-beta-label" style={{ display: 'block', fontWeight: 600 }}>
            {DISPLAY_COPY.showBeta}
          </span>
          <span className="pg-hint" style={{ marginTop: 2 }}>
            {DISPLAY_COPY.showBetaHint}
          </span>
        </div>
        <span
          className="pg-on"
          data-on={on ? 'true' : 'false'}
          data-testid="pref-show-beta-state"
        >
          {on ? DISPLAY_COPY.betaOn : DISPLAY_COPY.betaOff}
        </span>
        <Switch
          checked={on}
          aria-labelledby="pref-show-beta-label"
          data-testid="pref-show-beta"
          onCheckedChange={(checked) =>
            props.onChange({
              ...props.draft,
              display: { ...props.draft.display, showBeta: checked },
            })
          }
        />
      </div>
      <div>
        <span className="pg-lbl">{DISPLAY_COPY.betaAdds}</span>
        <ul className="pg-list-rule" data-testid="pref-beta-adds">
          {BETA_FEATURE_NOTES.map((note) => (
            <li key={note.id}>
              <span style={{ fontWeight: 600 }}>{note.label}</span>
              <span className="pg-hint">{note.hint}</span>
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}

/**
 * Dissemination defaults (only while Beta is on in the draft).
 *
 * @param props - Section props plus a link to the station defaults
 * @example
 * const _ = true;
 */
export function DisseminationSection(
  props: SectionProps & { stationDefaultsLink: ReactNode },
) {
  const setApp = appSetter(props);
  const { app } = props.draft;
  return (
    <Section {...props} id="d" label="Dissemination" answer={disseminationAnswer(app)}>
      <SelectField
        id="pref-channel"
        label="Default channel"
        value={app.channel}
        options={CHANNEL_OPTIONS}
        onChange={(value) => setApp({ channel: value as AppPreferences['channel'] })}
      />
      <SelectField
        id="pref-format"
        label="Default format"
        value={app.format}
        options={FORMAT_OPTIONS}
        onChange={(value) => setApp({ format: value as AppPreferences['format'] })}
      />
      {props.stationDefaultsLink}
    </Section>
  );
}
