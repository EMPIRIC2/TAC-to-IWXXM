/** Operator-visible copy catalog part 3. */
import type { OperatorVisibleCopyEntry } from '@/models/operatorCopy';
import * as C from './operatorVisibleCopyConsts';

/**
 * OPERATOR_VISIBLE_COPY_PART3.
 */
export const OPERATOR_VISIBLE_COPY_PART3: OperatorVisibleCopyEntry[] = [
  { id: 'profiles.draft-heading', text: C.PROFILES_DRAFT_HEADING },
  { id: 'profiles.draft-help', text: C.PROFILES_DRAFT_HELP },
  { id: 'profiles.draft-new-template', text: C.PROFILES_DRAFT_NEW_TEMPLATE },
  { id: 'profiles.draft-duplicate', text: C.PROFILES_DRAFT_DUPLICATE },
  { id: 'profiles.draft-import-label', text: C.PROFILES_DRAFT_IMPORT_LABEL },
  {
    id: 'profiles.draft-import-placeholder',
    text: C.PROFILES_DRAFT_IMPORT_PLACEHOLDER,
  },
  { id: 'profiles.draft-save', text: C.PROFILES_DRAFT_SAVE },
  { id: 'profiles.draft-activate', text: C.PROFILES_DRAFT_ACTIVATE },
  { id: 'profiles.draft-status-idle', text: C.PROFILES_DRAFT_STATUS_IDLE },
  { id: 'profiles.draft-status-draft', text: C.PROFILES_DRAFT_STATUS_DRAFT },
  { id: 'profiles.draft-status-saved', text: C.PROFILES_DRAFT_STATUS_SAVED },
  { id: 'profiles.draft-status-activated', text: C.PROFILES_DRAFT_STATUS_ACTIVATED },
  {
    id: 'profiles.draft-blocks-heading',
    text: C.PROFILES_DRAFT_BLOCKS_HEADING,
  },
  { id: 'profiles.draft-blocks-help', text: C.PROFILES_DRAFT_BLOCKS_HELP },
  {
    id: 'profiles.draft-block-observation',
    text: C.PROFILES_DRAFT_BLOCK_OBSERVATION,
  },
  { id: 'profiles.draft-block-cloud', text: C.PROFILES_DRAFT_BLOCK_CLOUD },
  { id: 'profiles.draft-block-rvr', text: C.PROFILES_DRAFT_BLOCK_RVR },
  { id: 'profiles.draft-card-wind', text: C.PROFILES_DRAFT_CARD_WIND },
  {
    id: 'profiles.draft-card-visibility',
    text: C.PROFILES_DRAFT_CARD_VISIBILITY,
  },
  {
    id: 'profiles.draft-card-cloud-amount',
    text: C.PROFILES_DRAFT_CARD_CLOUD_AMOUNT,
  },
  { id: 'profiles.draft-card-rvr', text: C.PROFILES_DRAFT_CARD_RVR },
  { id: 'profiles.draft-tooltip-new', text: C.PROFILES_DRAFT_TOOLTIP_NEW },
  {
    id: 'profiles.draft-tooltip-duplicate',
    text: C.PROFILES_DRAFT_TOOLTIP_DUPLICATE,
  },
  { id: 'profiles.draft-tooltip-import', text: C.PROFILES_DRAFT_TOOLTIP_IMPORT },
  { id: 'profiles.draft-tooltip-save', text: C.PROFILES_DRAFT_TOOLTIP_SAVE },
  { id: 'profiles.draft-tooltip-activate', text: C.PROFILES_DRAFT_TOOLTIP_ACTIVATE },
  {
    id: 'profiles.draft-diagnostics-heading',
    text: C.PROFILES_DRAFT_DIAGNOSTICS_HEADING,
  },
  { id: 'profiles.draft-diagnostics-help', text: C.PROFILES_DRAFT_DIAGNOSTICS_HELP },
  { id: 'profiles.draft-captures-heading', text: C.PROFILES_DRAFT_CAPTURES_HEADING },
  { id: 'profiles.draft-yaml-lock', text: C.PROFILES_DRAFT_YAML_LOCK },
  { id: 'profiles.draft-activate-blocked', text: C.PROFILES_DRAFT_ACTIVATE_BLOCKED },
  { id: 'profiles.draft-sample-heading', text: C.PROFILES_DRAFT_SAMPLE_HEADING },
  { id: 'profiles.draft-sample-help', text: C.PROFILES_DRAFT_SAMPLE_HELP },
  {
    id: 'profiles.draft-sample-placeholder',
    text: C.PROFILES_DRAFT_SAMPLE_PLACEHOLDER,
  },
  { id: 'beta.badge', text: C.BETA_BADGE_LABEL },
  { id: 'beta.feedback-help', text: C.BETA_FEEDBACK_HELP },
  { id: 'beta.feedback-link', text: C.BETA_FEEDBACK_LINK_LABEL },
  {
    id: 'convert.library-shipped-fallback-note',
    text: C.CONVERT_LIBRARY_SHIPPED_FALLBACK_NOTE,
  },
  ...Object.entries(C.SHELL_NAV_LABELS).map(([view, text]) => ({
    id: `shell.nav.${view}`,
    text,
  })),
  ...Object.entries(C.SHELL_FOOTER_LABELS).map(([link, text]) => ({
    id: `shell.footer.${link}`,
    text,
  })),
  ...C.SHELL_SIGN_OUT_SCOPES.flatMap((item) => [
    { id: `shell.sign-out.${item.scope}.label`, text: item.label },
    { id: `shell.sign-out.${item.scope}.hint`, text: item.hint },
    { id: `shell.sign-out.${item.scope}.aria`, text: item.aria },
  ]),
  { id: 'shell.menu-button', text: C.SHELL_MENU_BUTTON_LABEL },
  { id: 'shell.sign-in', text: C.SHELL_SIGN_IN_LABEL },
  { id: 'shell.sign-out', text: C.SHELL_SIGN_OUT_LABEL },
  { id: 'shell.signed-in', text: C.SHELL_SIGNED_IN_NOTE },
  { id: 'shell.open-profile', text: C.SHELL_OPEN_PROFILE_LABEL },
  { id: 'shell.dark-theme', text: C.SHELL_DARK_THEME_LABEL },
  { id: 'shell.beta-off', text: C.SHELL_BETA_OFF_NOTE },
  { id: 'shell.beta-turn-on', text: C.SHELL_BETA_TURN_ON_LABEL },
  { id: 'shell.placeholder', text: C.SHELL_PLACEHOLDER_NOTE },
  { id: 'shell.open-help-checklist', text: C.SHELL_OPEN_HELP_CHECKLIST_LABEL },
  ...C.THEME_OPTIONS.map((option) => ({
    id: `display.theme.${option.id}`,
    text: option.label,
  })),
  ...C.COLOUR_VISION_OPTIONS.flatMap((option) => [
    { id: `display.colour-vision.${option.id}.label`, text: option.label },
    { id: `display.colour-vision.${option.id}.hint`, text: option.hint },
  ]),
  ...C.TEXT_SIZE_OPTIONS.map((option) => ({
    id: `display.text-size.${option.id}`,
    text: option.label,
  })),
  ...C.BETA_FEATURE_NOTES.flatMap((note) => [
    { id: `display.beta-adds.${note.id}.label`, text: note.label },
    { id: `display.beta-adds.${note.id}.hint`, text: note.hint },
  ]),
  ...Object.entries(C.DISPLAY_COPY).map(([key, text]) => ({
    id: `display.${key}`,
    text,
  })),
];
