/**
 * Preferences: theme, colour vision, text size, larger report text,
 * underline links, reduce motion, and Beta features. Each change is stored
 * in the browser and applies at once.
 * [Corpus: ui-style §Themes and display preferences] [Corpus: fr FR-083]
 * [Corpus: tech-spec TR-U01 TR-U02 TR-U06 TR-U10]
 */

import { useTheme } from 'next-themes';

import { useDisplayPreferences } from '@/hooks/useDisplayPreferences';
import {
  COLOUR_VISION_OPTIONS,
  DISPLAY_COPY,
  TEXT_SIZE_OPTIONS,
  THEME_OPTIONS,
  type DisplayPreferences,
} from '@/utils/displayPreferences';
import { Switch } from './ui/switch';
import { ToggleGroup, ToggleGroupItem } from './ui/toggle-group';

const LABEL_CLASS = 'mb-[0.286rem] block text-sm font-normal text-muted-foreground';
const HINT_CLASS = 'block text-sm font-normal text-muted-foreground';

/**
 * One radio option drawn as a 44px row with a border.
 */
function RadioOption(props: {
  name: string;
  value: string;
  label: string;
  hint?: string;
  checked: boolean;
  onSelect: (value: string) => void;
}) {
  return (
    <label
      className={`mb-0 flex min-h-control cursor-pointer items-center gap-[0.571rem] border px-[0.857rem] py-[0.286rem] text-base ${
        props.checked
          ? 'border-2 border-primary bg-info-surface font-medium'
          : 'border-border font-normal'
      }`}
    >
      <input
        type="radio"
        className="size-[1.286rem] shrink-0 accent-primary"
        name={props.name}
        value={props.value}
        checked={props.checked}
        data-testid={`${props.name}-${props.value}`}
        onChange={() => props.onSelect(props.value)}
      />
      <span>
        {props.label}
        {props.hint ? <span className={HINT_CLASS}>{props.hint}</span> : null}
      </span>
    </label>
  );
}

/**
 * One checkbox row with a label and a hint.
 */
function FlagRow(props: {
  field: 'largerReportText' | 'underlineLinks' | 'reduceMotion';
  testId: string;
  preferences: DisplayPreferences;
  onChange: (patch: Partial<DisplayPreferences>) => void;
}) {
  const { field } = props;
  return (
    <label className="mb-0 flex min-h-control cursor-pointer items-start gap-[0.714rem] text-base font-normal">
      <input
        type="checkbox"
        className="mt-[0.143rem] size-[1.286rem] shrink-0 accent-primary"
        checked={props.preferences[field]}
        data-testid={props.testId}
        onChange={(event) => props.onChange({ [field]: event.target.checked })}
      />
      <span>
        {DISPLAY_COPY[field]}
        <span className={HINT_CLASS}>{DISPLAY_COPY[`${field}Hint`]}</span>
      </span>
    </label>
  );
}

/**
 * Display controls on the Preferences page.
 * @example
 * const _ = true;
 */
export function PreferencesDisplaySection() {
  const { theme = 'system', setTheme } = useTheme();
  const [preferences, update] = useDisplayPreferences();

  return (
    <section
      className="flex flex-col gap-[0.857rem] rounded-lg border border-border bg-card p-[1.143rem]"
      data-testid="preferences-display"
      aria-labelledby="preferences-display-heading"
    >
      <div>
        <h2
          id="preferences-display-heading"
          className="text-lg font-medium text-foreground"
        >
          {DISPLAY_COPY.heading}
        </h2>
        <p className="text-sm text-muted-foreground">{DISPLAY_COPY.intro}</p>
      </div>
      <div>
        <span className={LABEL_CLASS} id="pref-theme-label">
          {DISPLAY_COPY.theme}
        </span>
        <div
          role="radiogroup"
          aria-labelledby="pref-theme-label"
          className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-[0.571rem]"
        >
          {THEME_OPTIONS.map((option) => (
            <RadioOption
              key={option.id}
              name="pref-theme"
              value={option.id}
              label={option.label}
              checked={theme === option.id}
              onSelect={setTheme}
            />
          ))}
        </div>
      </div>
      <div>
        <span className={LABEL_CLASS} id="pref-cv-label">
          {DISPLAY_COPY.colourVision}
        </span>
        <div
          role="radiogroup"
          aria-labelledby="pref-cv-label"
          className="grid grid-cols-[repeat(auto-fit,minmax(20rem,1fr))] gap-[0.571rem]"
        >
          {COLOUR_VISION_OPTIONS.map((option) => (
            <RadioOption
              key={option.id}
              name="pref-cv"
              value={option.id}
              label={option.label}
              hint={option.hint}
              checked={preferences.colourVision === option.id}
              onSelect={() => update({ colourVision: option.id })}
            />
          ))}
        </div>
        <span className={`${HINT_CLASS} mt-[0.429rem]`}>
          {DISPLAY_COPY.colourVisionHint}
        </span>
      </div>
      <div>
        <span className={LABEL_CLASS} id="pref-text-size-label">
          {DISPLAY_COPY.textSize}
        </span>
        <ToggleGroup
          type="single"
          variant="outline"
          aria-labelledby="pref-text-size-label"
          className="flex-wrap"
          value={preferences.textSize}
          onValueChange={(value) => {
            const option = TEXT_SIZE_OPTIONS.find((size) => size.id === value);
            if (option) {
              update({ textSize: option.id });
            }
          }}
        >
          {TEXT_SIZE_OPTIONS.map((option) => (
            <ToggleGroupItem
              key={option.id}
              value={option.id}
              data-testid={`pref-text-size-${option.id}`}
              className="flex-none items-baseline gap-[0.571rem] pt-[0.714rem]"
            >
              <span
                aria-hidden="true"
                className="font-semibold"
                style={{ fontSize: `${option.px}px` }}
              >
                Aa
              </span>
              {option.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <FlagRow
        field="largerReportText"
        testId="pref-larger-report-text"
        preferences={preferences}
        onChange={update}
      />
      <FlagRow
        field="underlineLinks"
        testId="pref-underline-links"
        preferences={preferences}
        onChange={update}
      />
      <FlagRow
        field="reduceMotion"
        testId="pref-reduce-motion"
        preferences={preferences}
        onChange={update}
      />
      <div className="flex flex-wrap items-center gap-x-[1.143rem] gap-y-[0.714rem] border-t border-rule pt-[0.857rem]">
        <div className="min-w-0 flex-[1_1_18rem]">
          <span id="pref-show-beta-label" className="block font-semibold">
            {DISPLAY_COPY.showBeta}
          </span>
          <span className={`${HINT_CLASS} mt-[0.143rem]`}>
            {DISPLAY_COPY.showBetaHint}
          </span>
        </div>
        <span
          className={`min-w-[2rem] font-semibold ${
            preferences.showBeta ? 'text-success-text' : 'text-secondary-text'
          }`}
          data-testid="pref-show-beta-state"
        >
          {preferences.showBeta ? DISPLAY_COPY.betaOn : DISPLAY_COPY.betaOff}
        </span>
        <Switch
          checked={preferences.showBeta}
          aria-labelledby="pref-show-beta-label"
          data-testid="pref-show-beta"
          onCheckedChange={(checked) => update({ showBeta: checked })}
        />
      </div>
    </section>
  );
}
