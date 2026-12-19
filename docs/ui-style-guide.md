# UI style guide

This file records living norms for the operator user interface in `apps/frontend`.
Engineers and agents use this guide when they change screens, labels, or layout.

**Audience:** engineering. Operators do not read this file. Operator-visible strings
(labels, help, toasts, `aria-label`) must stay plain language. Do not put planning
ids (evolve ids, journey ids, decision ids, `docs/…`) into those strings.

**How norms grow:** the **ui-ux-tweak** orchestrator closes a tweak, then appends one
row under **Changelog of norms**. When two norms conflict, a consolidation pull
request may rewrite a section. Cite the UX log ids that the consolidation retires
or merges.

**Required artifacts (every ui-ux-tweak):**

1. UX log under local `docs/ui-ux-tweaks/` from `_template.md` (tree is gitignored)
2. Regression test (Vitest or Playwright)
3. Minimal frontend change plus a **Changelog of norms** row here that links that
   UX log id

Apply these norms when you change the operator UI.

## Tokens / theme

- Prefer existing CSS variables and theme tokens under `apps/frontend/src/styles/` over one-off hex.
- Match surrounding surface density. avoid introducing a second visual system on a single screen.

### Colour tokens

- Colour roles come from the redesign file `colour-modes.json`. `apps/frontend/src/styles/theme.css` holds them as CSS variables and maps them to Tailwind names in `@theme inline` (for example `bg-card`, `text-secondary-text`, `border-rule`, `bg-selected`, `text-success-text`, `bg-beta-fill`).
- Shell and shared-control files must not use a raw `gray`, `slate`, `zinc` or other palette class, `white`, `black`, or a hex or `rgb()` value. `src/test/rawColourGuard.test.ts` fails on one. Other pages move to tokens in later phases.
- Status never relies on colour alone. Each status has a word and a shape.

### Themes and display preferences

- `data-theme` on `<html>` selects the theme: `light`, `dark`, `hc` (high contrast), `hcd` (high contrast dark). The default follows the device setting. The theme provider also writes the theme as a class, so `dark:` variants apply for `dark` and `hcd`.
- `data-cv` on `<html>` selects the colour-vision mode: `std`, `rg` (red-green safe), `by` (blue-yellow safe), `mono` (shades only). The design defines these modes for the light theme only, so they apply only with the light theme.
- Text size sets the root font size: Small 12.25px, Standard 14px, Large 16px, Extra large 18px. Write text and layout sizes in rem.
- "Underline links" (default on), "Larger report text" and "Reduce motion" are data attributes on `<html>`. Motion runs only when the device allows motion and "Reduce motion" is off.
- Display preferences are stored in the browser (`tac-to-iwxxm.display-preferences`). The Preferences page has the controls. A change applies when the operator saves (phase 3).

### Shared controls

- Use the components in `apps/frontend/src/app/components/ui`. Do not add a look-alike.
- Every control is at least 44px tall (`min-h-control`, `size-control`). The switch is drawn 52 by 28px with a 44px target.
- Buttons have no radius. Inputs, selects, panels and tooltips have a 2px radius.
- Focus is a 3px outline in the focus colour with a 1px offset. Do not remove the outline.
- Tag: `Badge`. Panel: `Card`. Segmented control: `ToggleGroup` or `Tabs`. Accordion row: `AccordionTrigger`.

## Shell

### Side menu

- The side menu replaces the primary tab strip and the brand banner. Do not add a top tab strip or a banner back.
- Width: 260px with labels. From 641 to 1100px it is a 68px icon rail. At 640px and below it is a top bar with the menu button; the button opens the tools block and the page list. The page is a container (`container-type: inline-size`); the rules are container queries in `styles/shell.css`.
- Order: Convert, Results, History, Rule catalogs, Code names, then the Beta pages Live map, Live feed, Station health, Dissemination.
- Beta pages are not in the menu until "Show Beta features" is on (default off). A Beta page that the operator opens by URL shows the Beta pages in the menu. While they are hidden, the menu shows "Beta features are off. Turn on".
- The Beta tag sits at the right of the menu label. In the icon rail a dot on the icon replaces the tag. Reuse the `beta` variant of `Badge`.
- Glossary is not in the menu. `/glossary` stays live.
- Each menu item is a link with its own URL. The selected item has `aria-current="page"`.
- Tools block, above the page list: Sign in (or the account card with Sign out), Help, Profile, and the Dark theme switch. Help is a page. Profile is selected on Profile, Preferences, Privacy and WIS2 setup.
- The Dark theme switch changes light and dark only. High contrast stays high contrast.

### Page frame

- A new page uses the page frame: 24px by 32px padding (32px by 48px from 1600px, 16px at 640px and below), a 21px heading, and one muted line below it.
- A page that is not built yet shows its heading and "This page is being built."

### Settings and reference pages (phase 3)

- Rule catalogs, Code names, Help, Preferences, Profile, Sign in and Privacy use the parts in `styles/settings-pages.css` and `app/components/page/PageParts.tsx`: a panel with a 4px left edge and a full-width head (small label, one answer line, chevron). One section is open at a time; the edge is the primary colour while open. Rule groups keep their level colour.
- A dotted-underline term explains itself on hover, focus or tap (`Tip`); its text is in the accessible name.
- Preferences apply on Save. The side panel previews the draft and shows "Unsaved changes" until it is saved. Reset puts the defaults in the draft.
- Destructive actions (Delete analytics data, Clear local data, Delete account) ask first in an alert dialog with a red top edge; Escape cancels.
- The first-visit consent banner is fixed to the bottom of the window: No thanks, Allow analytics, Choose. Analytics and error reports are off until allowed. The answer shows as a dark line with "Change in Privacy" and Close.
- Values the operator has not supplied yet (retention period, hosting country, data controller, privacy contact, re-ask interval, sign-in providers) show in square brackets from `data/privacyNotice.json`. Do not replace them with invented values.

### Page footer

- Every page ends with one line of links: GitHub, PyPI, API, Privacy (the Privacy page), Feedback, Terms. The line stays at the bottom of the page. It has no collapse handle.

## Layout / density

- One job per panel/section. prefer calm empty states over stacked chrome.
- Drawers and secondary actions should not compete with the primary convert path.
- Convert primary action strip (New TAC Convert Download latest): full-width three equal columns on `sm+` so Convert stays in the middle column. Do not left-pack unequal `min-w-*` widths.
- The side menu has Live map for the full-page live TAC map; Convert Results has no Map tab (map is page-only).
- The side menu has Station health for the public station availability and quality report card. Use plain grade letters and product names; no planning ids.
- Live map station cards: product + station in a compact header, observation-time select (not Newer/Earlier pills), TAC collapsed by default, explicit Send to converter via the existing map→workbench handoff.
- Live map TAC overlays (precip, temperature, wind vector, wind intensity, thunder, ice) are independent toggles beside product layers; same-station reports share one cluster point then a report picker — not fan-out pins.
- Live map popups (station, same-station cluster, area shape) open centred in the map pane: one animated pan to the popup midpoint after open; no Leaflet autoPan or keepInView edge nudging.
- Live map cluster chips (ICAO region at world zoom, ICAO sub-region at mid zoom) reuse the ICAO chip pill style with a station count; a chip click zooms to that cluster's bounds. Station chips appear at zoom 6 and closer.
- **Preferences** is a first-class **page**: Appearance, Accessibility (with glossary tips), Time, Converting (default report type, remarks, convert on paste, results collapsed, live checks and Live IWXXM, and the Conversion steps library pickers in a disclosure), Beta features, Dissemination while Beta is on, and Your data. The operator opens it from Profile. The display name is on Profile › Your details; the legacy Preferences dialog and the output-extension setting are removed (phase 3).
- Convert Help dialog covers Convert vs Validate, soft preview, paste tips, product pick, bulletin date/time, and common pitfalls; depth link points at same-origin `/help-files/operator-one-pager.md` (not a broken GitHub guides path).
- Preferences › Converting owns **Live validation** and **Live IWXXM** (not the Convert options strip). Convert options keep a single **Keep Remarks** control for leftover TAC + national remarks (both wire flags move together).
- Keep Remarks / Live toggles stay label-first checkboxes; do not reintroduce dual remarks checkboxes on Convert.

### Convert, Results and History (UI redesign phase 2)

[Corpus: fr FR-085 to FR-089] Design: Convert.dc.html, Results.dc.html, Main.dc.html. Styles: `styles/workpages.css` (theme roles only).

- **Convert** has one input panel (TAC report heading with the detected type, Examples, the report text, then New TAC · Convert · Download latest in three equal columns) and one panel under it for the state: draft ("The result appears here after you convert."), working (step of three, progress bar, Cancel), failed, offline, or the result.
- A failed convert says **where it stopped**: the report with the failing group marked, "Group N of M · role", the rule code (links to Rule catalogs), "To fix:" with one sentence, and how many groups after it were not checked. No IWXXM is shown for a failed report.
- The result panel has a coloured strip (converted: info; passed: solid success; not valid: error) and five sections, **one open at a time**: Notes, Decoded, IWXXM, Validation, Files. Validation opens first. Validation is a separate step after convert with five steps: Decode, TAC syntax, Convert, IWXXM XSD, IWXXM Schematron. A step the server skips says so; it is never shown as passed.
- **Recent work and Report options are drawers** (400px from the right). This reverses UX-2026-11-12-vertical-sidebar: Recent work is no longer a sidebar or rail. Report options holds report type, upload (.txt .metar .tac .xml .gz, 1 MB), output file name, Keep remarks, Multiple reports, and where drafts are kept.
- The unreachable-service panel keeps the report, lists what still works and what needs a connection, and gives the last try time (UTC) and the error code.
- The Convert steps tips panel is gone from Convert; its content belongs on the Help page.
- **Results** shows one report at a time with a report picker, a tall status strip, and four sections (Validation, Notes, Decoded groups, Files) whose left edge turns blue while open. Notes have Show group. A decoded group opens its IWXXM element excerpt and its notes. Files switch between IWXXM and Raw TAC.
- **History** groups reports as Needs attention, In progress, Finished and Trash (left edge red, blue, green, grey), each a row with a count tag and a one-line answer. A banner says how many reports need attention with Open the latest. Search, More (Import, Export) and New conversion sit in the heading row. Trash rows show the date they are deleted for good and Restore; Empty trash asks first.
- Status never relies on colour: every tag and step has a word and a mark (✓ ✕ ○ ◐ –).

## Copy / tone

- Write operator copy in plain language. Do not use planning vocabulary in labels,
  help, toasts, or `aria-label`.
- Do not use feature, journey, or theme shorthand (capability codes, journey ids, `theme V1`) on
  operator surfaces. Do not use vague filler (`stuff`). Keep articles (`a` / `an` /
  `the`).
- Prefer short, actionable empty-state and error text.
- TAC Validation log Notes: when a coded issue has no `hint`, show a scrubbed catalog reason/consequence line (acronym gloss when the template provides it). never leave title+Code-only for catalogued codes.
- Live map / station minimap Leaflet corner credit must name OpenStreetMap contributors and the Open Database License (ODbL), with a link to the OSM copyright page, not a bare "© OpenStreetMap".
- Live map Results chrome shows the report provider in a muted visible line near the newest-observation status (Aviation Weather Center via existing notice copy). do not leave that credit screen-reader-only.
- Live map Results chrome includes a live evaluation table for the current map product set: partial decode counts; lint counts; top lint codes; convert failures; IWXXM validation results; failure locations. Plain language only. Data comes from the latest cron snapshot (about every 15 minutes); do not imply per-pan freshness.

## Accessibility

- Visible focus. accessible names for icon-only controls.
- Do not rely on color alone for status.

## Motion

- Use motion for hierarchy/presence, not decoration. Prefer existing patterns when present.

## Test expectations

- **Vitest:** component/copy/class/`data-testid` invariants for local polish.
- **Playwright:** journey-visible layout or multi-step UX (cite journey id in the **test**, not in UI copy).

### Sample Vitest pattern (ui-ux-tweak)

```ts
// apps/frontend/src/…/Something.test.tsx
it("keeps the empty-state primary affordance visible", => {
 render(<Something />);
 expect(screen.getByRole("button", { name: /convert/i })).toBeVisible;
 // Assert the calm invariant this tweak owns , must fail before the fix lands.
});
```

Record the test path and red/green dates on `docs/ui-ux-tweaks/UX-YYYY-MM-DD-*.md`.

## Changelog of norms

| Date       | UX log                                                                                                           | Norm (one line)                                                                                                                                                                                                                                                                        |
| ---------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-10-29 | [UX-2026-10-29-brand-tac-to-iwxxm](ui-ux-tweaks/UX-2026-10-29-brand-tac-to-iwxxm.md)                             | Login (and matching auth card) brand mark uses the product name **TAC-to-IWXXM** exactly; do not CSS-uppercase that mark.                                                                                                                                                              |
| 2026-10-29 | [UX-2026-10-29-center-button-text](ui-ux-tweaks/UX-2026-10-29-center-button-text.md)                             | Shared `Button` default size: fixed height + flex center; no vertical padding that fights the line box (labels/icons stay optically centered).                                                                                                                                         |
| 2026-10-29 | [UX-2026-10-29-center-more-actions-buttons](ui-ux-tweaks/UX-2026-10-29-center-more-actions-buttons.md)           | More actions (and other full-width Convert secondary buttons): keep shared `Button` flex center; do not override with `justify-start`.                                                                                                                                                 |
| 2026-10-29 | [UX-2026-10-29-convert-polish](ui-ux-tweaks/UX-2026-10-29-convert-polish.md)                                     | Frame TAC INFO / severity feedback as notes on TAC input (not “lint failures” / “TAC lint: …”).                                                                                                                                                                                        |
| 2026-10-29 | [UX-2026-10-29-map-wrap-overlays](ui-ux-tweaks/UX-2026-10-29-map-wrap-overlays.md)                               | Live map overlays that must survive tile wrap paint at world-copy longitude offsets (−360 / 0 / +360).                                                                                                                                                                                 |
| 2026-10-29 | [UX-2026-10-29-issue-details-wrap-source-link](ui-ux-tweaks/UX-2026-10-29-issue-details-wrap-source-link.md)     | Issue details: wrap long field values (no horizontal scroll); Source http(s) URLs are links (`target="_blank"`, `rel="noopener noreferrer"`), labels stay plain text.                                                                                                                  |
| 2026-10-29 | [UX-2026-10-29-tac-issue-severity](ui-ux-tweaks/UX-2026-10-29-tac-issue-severity.md)                             | TAC notes list: error rows use destructive text + semibold and a light destructive tint; Note Warning stay default weight and no tint.                                                                                                                                                 |
| 2026-10-29 | [UX-2026-10-29-live-iwxxm-expand](ui-ux-tweaks/UX-2026-10-29-live-iwxxm-expand.md)                               | Live IWXXM preview: offer Expand/Collapse so operators can grow the XML viewer past the default squat max-height; keep soft-wrap available for long lines.                                                                                                                             |
| 2026-10-29 | [UX-2026-10-29-footer-links-horizontal](ui-ux-tweaks/UX-2026-10-29-footer-links-horizontal.md)                   | Public footer chrome links sit in one horizontal row (wrap allowed); keep the Beta badge with Feedback.                                                                                                                                                                                |
| 2026-10-29 | [UX-2026-10-29-drop-groups-chips](ui-ux-tweaks/UX-2026-10-29-drop-groups-chips.md)                               | Convert TAC notes: no Groups chip strip under the editor; group selection lives in Decoder, not as horizontal chips above the notes summary.                                                                                                                                           |
| 2026-10-29 | [UX-2026-10-29-convert-one-interface-examples](ui-ux-tweaks/UX-2026-10-29-convert-one-interface-examples.md)     | Convert empty state: example chips sit in a bar above the TAC editor inside the main convert card; Other tasks sit in one tight row under that card , not a separate far strip.                                                                                                        |
| 2026-10-29 | [UX-2026-10-29-drop-mass-ingest](ui-ux-tweaks/UX-2026-10-29-drop-mass-ingest.md)                                 | Convert drop-zone chrome keeps Select files; do not show Mass Ingest beside it.                                                                                                                                                                                                        |
| 2026-10-29 | [UX-2026-10-29-downloads-file-mgmt](ui-ux-tweaks/UX-2026-10-29-downloads-file-mgmt.md)                           | Results → Downloads is file management only (title, status chip, download/copy/remove). Conversion XML and assessment details belong on Results → IWXXM; picking a Downloads row focuses that file on IWXXM.                                                                           |
| 2026-10-29 | [UX-2026-10-29-scrub-ev-operator-copy](ui-ux-tweaks/UX-2026-10-29-scrub-ev-operator-copy.md)                     | Lint issue list, Issue details, and tags show operator language only , never evolve ids, test ids, or ticket shorthand.                                                                                                                                                                |
| 2026-10-29 | [UX-2026-10-29-live-decode-phrases](ui-ux-tweaks/UX-2026-10-29-live-decode-phrases.md)                           | Live decode may group adjacent TAC tokens into natural-language phrase rows (joined Code, one Explanation); do not change the decode wire contract.                                                                                                                                    |
| 2026-10-29 | [UX-2026-10-29-examples-bar-above-tac](ui-ux-tweaks/UX-2026-10-29-examples-bar-above-tac.md)                     | Convert catalog Examples sit in a compact bar above the TAC editor , not inside the Settings product/profile panel.                                                                                                                                                                    |
| 2026-10-29 | [UX-2026-10-29-scrub-vague-jargon-operator-copy](ui-ux-tweaks/UX-2026-10-29-scrub-vague-jargon-operator-copy.md) | Operator copy stays concrete: no feature/journey/theme shorthand (capability codes, journey ids, or theme codes) and no vague filler (`stuff`); keep normal English articles.                                                                                                          |
| 2026-10-30 | [UX-2026-10-30-console-log-enrichment](ui-ux-tweaks/UX-2026-10-30-console-log-enrichment.md)                     | Conversion / validation log Notes: when a coded issue has no `hint`, show a scrubbed catalog reason/consequence line (acronym gloss when the template provides it); never leave title+Code-only for catalogued codes.                                                                  |
| 2026-10-30 | [UX-2026-10-30-map-data-attribution](ui-ux-tweaks/UX-2026-10-30-map-data-attribution.md)                         | Live map / station minimap Leaflet corner credit names OpenStreetMap contributors and ODbL (link OSM copyright page); not a bare "© OpenStreetMap".                                                                                                                                    |
| 2026-10-30 | [UX-2026-10-30-convert-button-center](ui-ux-tweaks/UX-2026-10-30-convert-button-center.md)                       | Convert primary action strip: full-width three equal columns (New TAC \| Convert \| Download latest); Convert stays in the middle column. Do not left-pack unequal min-widths.                                                                                                         |
| 2026-10-31 | [UX-2026-10-31-drop-console-chrome](ui-ux-tweaks/UX-2026-10-31-drop-console-chrome.md)                           | Operator log surfaces (conversion/validation log + Lint issue catalog) render inline , no collapsible "Console" shell/heading framing them. A **Clear log** affordance may remain as a small standalone control without a "Console" label.                                             |
| 2026-11-02 | [UX-2026-11-02-cite-live-map-provider](ui-ux-tweaks/UX-2026-11-02-cite-live-map-provider.md)                     | Live map Results chrome shows Aviation Weather Center report credit in a muted visible line near newest-observation status; not screen-reader-only.                                                                                                                                    |
| 2026-11-02 | [UX-2026-11-02-sticky-results-header](ui-ux-tweaks/UX-2026-11-02-sticky-results-header.md)                       | Results drawer: title + Hide and the results tab strip stay pinned above the scrolling tab body (chrome outside the overflow scrollport).                                                                                                                                              |
| 2026-11-02 | [UX-2026-11-02-compact-map-result-card](ui-ux-tweaks/UX-2026-11-02-compact-map-result-card.md)                   | Live map station cards: product + station header, observation-time select (not Newer/Earlier pills), TAC collapsed by default, Send to converter via existing handoff.                                                                                                                 |
| 2026-11-02 | [UX-2026-11-02-preferences-visual](ui-ux-tweaks/UX-2026-11-02-preferences-visual.md)                             | Workbench Help Preferences chrome and User Preferences modal: dark outline (primary blue border, transparent fill); Preferences stays display-name + output-extension only.                                                                                                            |
| 2026-11-07 | [UX-2026-11-07-convert-chrome-polish](ui-ux-tweaks/UX-2026-11-07-convert-chrome-polish.md)                       | Convert empty state uses the same bordered converter chrome (no marketing hero); product type always on the toolbar; Settings cog rightmost with slow-fade hover cards; drop Results console + lint catalog panels; full-bleed collapsible footer; output-extension caret nudged left. |
| 2026-11-10 | [UX-2026-11-10-live-decode-drawer-fill](ui-ux-tweaks/UX-2026-11-10-live-decode-drawer-fill.md)                   | Results Decoder tab: pinned Live decode fills the drawer body height; scroll inside the panel (no squat max-height clamp).                                                                                                                                                             |
| 2026-11-10 | [UX-2026-11-10-recent-work-rail-results-fill](ui-ux-tweaks/UX-2026-11-10-recent-work-rail-results-fill.md)       | Collapsed Recent work: sticky ~½″ vertical rail up to the primary action strip; Results IWXXM fills drawer by default (Expand grows further; Collapse returns to fill).                                                                                                                |
| 2026-11-12 | [UX-2026-11-12-vertical-sidebar](ui-ux-tweaks/UX-2026-11-12-vertical-sidebar.md)                                 | Recent work stays a right-column sidebar at every viewport width; do not stack it under the convert body on narrow / portrait layouts.                                                                                                                                                 |
| 2026-11-12 | [UX-2026-11-12-map-full-page](ui-ux-tweaks/UX-2026-11-12-map-full-page.md)                                       | Shell primary nav exposes Live map as the full-page live TAC map home; Results → Map was later removed (page-only map).                                                                                                                                                                |
| 2026-11-13 | UX-2026-11-13-live-map-nav-label                                                                                 | Shell nav and page chrome use Live map (was Decode visuals); keep `shell-nav-visuals` test id.                                                                                                                                                                                         |
| 2026-11-13 | UX-2026-11-13-results-no-map-tab                                                                                 | Convert Results no longer shows a Map tab; operators use Live map for the live TAC map.                                                                                                                                                                                                |
| 2026-11-12 | [UX-2026-11-12-code-name-dictionary](ui-ux-tweaks/UX-2026-11-12-code-name-dictionary.md)                         | Primary shell **Code names** tab: searchable dictionary table with Product / Country / WMO amendment filters; additive nav peer to Convert, History, and Rule catalogs (not nested under Rule catalogs).                                                                               |
| 2026-11-13 | [UX-2026-11-13-decode-map-tac-layers](ui-ux-tweaks/UX-2026-11-13-decode-map-tac-layers.md)                       | Live map TAC overlays (precip, temperature, wind vector, wind intensity, thunder, ice) are independent toggles beside product layers; same-station reports share one cluster point then a report picker — not fan-out pins.                                                            |
| 2026-11-24 | UX-2026-11-24-live-map-eval-table                                                                                | Live map once showed a live evaluation table from cron ~15m snapshot (FR-045). **Superseded for UI host:** eval counts live on Station health only (see UX-2026-12-02).                                                                                                              |
| 2026-11-26 | UX-2026-11-26-station-health-eval-benchmark                                                                      | Station health: Live evaluation benchmark panel from the same FR-045 snapshot; plain counts and product failure breakdown; do not imply the grade-table time window.                                                                                                                   |
| 2026-12-08 | UX-2026-12-08-live-map-popup-centre-icao-clusters                                                               | Live map popups open centred in the map pane (single pan, autoPan/keepInView off); cluster chips reuse the ICAO chip pill with a count and key on ICAO region (zoom < 4) then sub-region (4 to < 6); station chips at zoom >= 6.                                            |
| 2026-12-08 | UX-2026-12-08-live-map-station-table-warnings                                                                   | Live map controls sit in one wrapping row with right-aligned status; a Stations-in-view table (Find, Sort, Product, Weather, Age; horizontal scroll; row click opens the dense station card) and an Active warnings strip sit under the map; the Health overlay checkbox (default off) adds a Grade column and colours chips A green / B yellow / C orange / F red / n/a grey. |
| 2026-12-08 | UX-2026-12-08-station-health-search-station-panel                                                               | Station health filter row starts with a station search box (placeholder: ICAO, name or list: TTPP, MZBZ, MK*) with a debounced typeahead; stat tiles above the matrix; the matrix box scrolls at about 420 px; a full-width station panel opens from a suggestion, a matrix row, or ?station=; definitions live in one details drawer.                     |
| 2026-12-08 | UX-2026-12-08-decoded-wind-vis-units                                                                            | Decoded live map values use natural language with units: wind as compass + knots + gusts (ENE 15 kt, gusts 25; Variable 3 kt; Calm), visibility as 10 km+ / 6 km / 800 m, cloud as Few 1 800 ft, scattered 3 000 ft; age in minutes or hours, red and bold past 60 min.                                                                      |
| 2026-12-02 | UX-2026-12-02-ui-nav-prefs-eval                                                                                  | Convert Results tab **Console** → **TAC Validation**; Preferences became a shell peer tab/page (later revised — see UX-2026-12-02-prefs-banner-cog); remove Live evaluation block from Live map (Station health remains the eval host).                                              |
| 2026-12-02 | UX-2026-12-02-prefs-banner-cog                                                                                   | Shared brand banner below primary tabs on all shell + Sign In routes; Preferences removed from tab strip; brand-bar Preferences navigates to Preferences page and is dark-selected when that page is active (not popup-primary).                                                     |
| 2026-12-04 | UX-2026-12-04-beta-nav-live-map-station-health                                                                   | Live map + Station health are the rightmost primary tabs and show a compact Beta badge; other primary tabs have no nav beta.                                                                                                                                                          |
| 2026-12-02 | UX-2026-12-02-live-iwxxm-remarks-ux                                                                              | Loading-only while processing; Results default TAC Validation; Live validation + Live IWXXM in Preferences; Keep Remarks compresses leftover + national remarks.                                                                                                                     |
| 2026-12-02 | UX-2026-12-02-drop-preview-notes                                                                                 | Drop Convert soft-preview / Validate guidance paragraph (and sibling About soft-preview guidance). TAC Validation Results remain the primary feedback surface; do not relocate the dropped copy.                                                                                    |
| 2026-12-18 | UX-2026-12-18-ui-redesign-phase-2 | Convert, Results and History rebuilt to the design: one result panel with five sections, where-it-stopped on failure, separate Validate step, Recent work and Report options as drawers (reverses UX-2026-11-12-vertical-sidebar), Results page, History groups with a 30-day trash. |
| 2026-12-18 | UX-2026-12-18-ui-redesign-phase-1 | Side menu replaces the primary tab strip and the brand banner; Beta pages hidden until "Show Beta features" is on; Glossary out of the menu; one-line page footer without collapse; four themes, four colour-vision modes, four text sizes, 44px controls, colour tokens. Retires the tab strip, banner and footer-collapse norms of UX-2026-11-07-convert-chrome-polish (footer part), UX-2026-12-02-prefs-banner-cog and UX-2026-12-04-beta-nav-live-map-station-health. |
| 2026-12-03 | UX-2026-12-03-tac-validation-tab-only                                                                            | Fold under-TAC lint summary, jump list, and Failed-TAC cue into Results → TAC Validation; rename Conversion / validation log → TAC Validation log; no separate “issues raised” path beside the editor.                                                                              |
| 2026-11-26 | [UX-2026-11-26-convert-optional-params](ui-ux-tweaks/UX-2026-11-26-convert-optional-params.md)                   | Convert optional parameters: one Conversion options block (filename full-width + compact label-first toggles); long option help in tooltip/`title` and About these options — not always-visible multi-line paragraphs.                                                               |
| 2026-11-30 | UX-2026-11-30-expound-operator-instructions                                                                     | Convert Help dialog expounds Convert vs Validate, soft preview, paste tips, product pick, bulletin date/time, Caribbean pitfalls; one-pager served from `apps/frontend/public/help-files/`.                                                                                                |
| 2026-12-01 | [UX-2026-12-01-cmo-ux-streamline-remarks](ui-ux-tweaks/UX-2026-12-01-cmo-ux-streamline-remarks.md)               | Convert validation failures use danger/red chrome (status label, Errors list, conversion log). Soft/live IWXXM preview never claims Valid; Validate IWXXM remains the full-check path. Remarks toggles may show a short outcome toast after convert.                                 |
