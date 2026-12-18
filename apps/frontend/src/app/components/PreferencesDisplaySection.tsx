/**
 * Preferences: theme, colour vision, text size, larger report text,
 * underline links, reduce motion, and Beta features. Each change is stored
 * in the browser and applies at once.
 * [Corpus: ui-style §Themes and display preferences] [Corpus: fr FR-083]
 * [Corpus: tech-spec TR-U01 TR-U02 TR-U06 TR-U10]
 */

import * as RadioGroupPrimitive from '@radix-ui/react-radio-group';
import { useTheme } from 'next-themes';

import { useDisplayPreferences } from '@/hooks/useDisplayPreferences';
import {
  BETA_FEATURE_NOTES,
  COLOUR_VISION_OPTIONS,
  DISPLAY_COPY,
  TEXT_SIZE_OPTIONS,
  THEME_OPTIONS,
  type ColourVision,
  type DisplayPreferences,
} from '@/utils/displayPreferences';
import { Switch } from './ui/switch';
import { ToggleGroup, ToggleGroupItem } from './ui/toggle-group';

const LABEL_CLASS = 'mb-[0.286rem] block text-sm font-normal text-muted-foreground';
/** Text size buttons are 48px tall as drawn, above the shared 44px minimum. */
const TEXT_SIZE_ITEM_STYLE = { minHeight: 'max(48px, 3.429rem)' };
const SWATCH_CLASS = 'h-[1.714rem] w-[1rem]';
const HINT_CLASS = 'block text-sm font-normal text-muted-foreground';

/**
 * One theme option drawn as a 44px row with a border.
 */
function RadioOption(props: {
  name: string;
  value: string;
  label: string;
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
      <span>{props.label}</span>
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
        <RadioGroupPrimitive.Root
          aria-labelledby="pref-cv-label"
          className="grid grid-cols-[repeat(auto-fit,minmax(20rem,1fr))] gap-[0.571rem]"
          value={preferences.colourVision}
          onValueChange={(value) => update({ colourVision: value as ColourVision })}
        >
          {COLOUR_VISION_OPTIONS.map((option) => (
            <RadioGroupPrimitive.Item
              key={option.id}
              value={option.id}
              data-testid={`pref-cv-${option.id}`}
              className="flex min-h-[4.571rem] cursor-pointer items-center gap-[0.857rem] border border-border bg-card px-[0.857rem] py-[0.571rem] text-left text-base font-normal text-foreground data-[state=checked]:border-2 data-[state=checked]:border-primary data-[state=checked]:bg-info-surface"
            >
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{option.label}</span>
                <span className={HINT_CLASS}>{option.hint}</span>
              </span>
              {/* The nested data-cv shows this option's own colours. */}
              <span
                aria-hidden="true"
                data-cv={option.id}
                className="flex shrink-0 gap-[0.143rem]"
              >
                <span className={`${SWATCH_CLASS} bg-success-solid`} />
                <span className={`${SWATCH_CLASS} bg-warning-solid`} />
                <span className={`${SWATCH_CLASS} bg-error-solid`} />
                <span
                  className={`${SWATCH_CLASS} border border-border bg-info-solid`}
                />
              </span>
            </RadioGroupPrimitive.Item>
          ))}
        </RadioGroupPrimitive.Root>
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
              style={TEXT_SIZE_ITEM_STYLE}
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
      <div>
        <span className={LABEL_CLASS}>{DISPLAY_COPY.betaAdds}</span>
        <ul className="m-0 list-none p-0" data-testid="pref-beta-adds">
          {BETA_FEATURE_NOTES.map((note) => (
            <li key={note.id} className="border-t border-rule py-[0.571rem]">
              <span className="font-semibold">{note.label}</span>
              <span className={HINT_CLASS}>{note.hint}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
