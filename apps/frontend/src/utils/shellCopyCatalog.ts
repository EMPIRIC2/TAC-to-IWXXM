/** Text of the page frame: beta badge, menu, sign-in, and display settings. */
import type { OperatorVisibleCopyEntry } from '@/models/operatorCopy';
import * as C from './operatorVisibleCopyConsts';

/** Text of the page frame: beta badge, menu, sign-in, and display settings. */
export const SHELL_COPY_ENTRIES: OperatorVisibleCopyEntry[] = [
  { id: 'beta.badge', text: C.BETA_BADGE_LABEL },
  { id: 'beta.feedback-help', text: C.BETA_FEEDBACK_HELP },
  { id: 'beta.feedback-link', text: C.BETA_FEEDBACK_LINK_LABEL },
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
