# Changelog

All notable user-facing and deployable changes for TAC to IWXXM.

## Unreleased

### Added
- Convert has a **Guided** way: it asks one field at a time, shows the words and marks of the
  service, and ends with a review of what is missing. It can also hold several METAR, SPECI or TAF
  reports. Each report has a tab with its number of errors, and one run converts all of them, one
  after another. A report that fails does not stop the next one, Stop keeps the finished ones, and
  after a lost connection Try again continues with the ones left (FR-111, D-046).
  [Corpus: product §F7] [Corpus: ui-style]
- The result panel of Convert has one row for each report, with See breakdown or Fix, and the
  validation steps. Notes, values and the IWXXM text are on Results and Breakdown. Report options
  no longer has a report type or Multiple reports: both follow the text. **Keep remarks is now on
  at first**; Preferences can change it (FR-085, D-047). [Corpus: ui-style]
- New page **Breakdown** (`/breakdown`), opened from Results. It shows the converted report group by
  group: the TAC, its meaning in words, and the exact piece of the IWXXM file that each part makes.
  The same rows are a table that you can print or save as CSV. It replaces the list of decoded
  groups in Results; a note's rule code now opens Rule catalogs (FR-108, D-043).
  [Corpus: product §F7] [Corpus: ui-style]
- TAC checks now find values that cannot be true, such as a wind direction of 370 degrees, a dew
  point above the temperature or an end before its start. Each one is an error on that value only.
  Unusual values are warnings. **A report with such an error now answers `ok: false`** (D-039).
  A hazard, cause, status, effect, area or colour that is not in its WMO list is the warning
  `VALUE_NOT_LISTED` and stays as typed (D-040). An intensity change of a tropical cyclone that is
  not listed is the same warning, and its IWXXM file holds the advisory as text only (D-048).
  For one report, `POST /api/v1/lint-tac` also tells what a conversion would leave out.
  [Corpus: product §F15] [Corpus: api] [Corpus: domain]
- `POST /api/v1/convert` has the option `keep_remarks`. It keeps the text from `RMK` in the IWXXM
  file as an XML comment (D-041). [Corpus: api]
- Every conversion now checks that each part of the TAC is in the IWXXM. Text that no part
  of the converter accounts for gives a `TAC_GROUP_NOT_CONVERTED` warning that quotes it and
  gives its place, for example the mistyped `NOISG`. `POST /api/v1/convert` has a new field
  `complete`. When it is false, Convert and Results say "Not complete" and not "Passed",
  because XSD and Schematron cannot see a value that is absent (TC-VAL-STRICT-024).
  [Corpus: product §F6] [Corpus: product §F7] [Corpus: api] [Corpus: ui-style]
- `R27/////`, a space weather intensity that a region repeats and an outlook period without `Z`
  no longer give a false warning (TC-VAL-STRICT-026). [Corpus: product §F6] [Corpus: domain]
- UI redesign phase 2: Convert, Results and History rebuilt to the design canvas.
  Convert shows one result panel (Notes, Decoded, IWXXM, Validation, Files), the
  step while converting with Cancel, where a failed report stopped and how to fix
  it, and what still works when the service is unreachable; Recent work and Report
  options are drawers. Results is its own page (`/results`) with each decoded group
  and its IWXXM element. History has Needs attention, In progress, Finished and a
  30-day Trash with restore and empty trash, search, import and export. API:
  `stopped_at` on convert, `include_iwxxm` on decode-tac, `trashed_at` and
  `purge_after` on work sessions, `DELETE /work-sessions/trash`,
  `GET /work-sessions/export`, `POST /work-sessions/import`, daily trash purge
  (FR-085 to FR-089, TC-UIR-201 to TC-UIR-305). [Corpus: ui-style] [Corpus: api]
  Hardened after an adversarial pass: incomplete history files and damaged tab
  data no longer break the pages, leaving Convert stops its run, offsets stay
  right after emoji, refused or unreadable answers show a lasting plain message,
  and focus stays put while a step works and returns to the drawer opener.
- UI redesign phase 4, Beta pages (behind "Show Beta features"; direct URLs
  work): Live map rebuilt to the design (filters panel, verdict, colour by,
  Selected station, Stations in view with All columns and CSV); new Live feed
  at `/live-feed` over the 15-minute evaluation snapshots, with freshness,
  pause, filters and lateness (`GET /api/v1/live-feed`); Station health rebuilt
  around the "met WMO standards" verdict with five column views, compare up to
  four stations, CSV and PDF audit report, expected METAR and TAF schedules and
  an incident log (sign-in to write). Grade letters are gone from Station
  health. New tables by migrations `20261218_0040` and `20261218_0041`
  (FR-090 to FR-095, TC-BETA-001..008). [Corpus: fr] [Corpus: api]
- Each page has its own URL: `/history`, `/rule-catalogs`, `/code-names`,
  `/glossary`, `/live-map`, `/station-health`, `/preferences`, `/login`,
  `/register`, `/reset-password` (Convert stays at `/`). Tab clicks change the
  address; Back, Forward, Reload, bookmarks, and "open in new tab" work. Each
  page is served as its own HTML file with its own title, description, and
  canonical URL; the sitemap lists the public pages; History, Preferences, and
  sign-in pages are `noindex`. `/live-map?station=<ICAO>` centres the map
  (`appRoutes.json`, `useAppRoute.ts`, `seoPageHtml.ts`, TC-EV-PAGEURL-001..005,
  `make test-live-page-urls`). [Corpus: system-spec §Page URLs]
- Live map Stations-in-view table under the map canvas: one row per visible
  station with ICAO, name, decoded METAR weather and cloud, T / Td, QNH, wind,
  visibility, flags, age, TREND, TAF in force now, METAR-vs-TAF agreement, and
  next TAF; Find, Sort, Product, Weather, and Age filters; a row click opens the
  station card and pans to it (`LiveMapStationTable.tsx`, FR-080, TC-F37-020,
  TC-F37-021). [Corpus: product §F37] [Corpus: ui-style]
- Live map Active warnings strip: SIGMET, VAA, TCA, VONA, and AIRMET places
  active now, ordered by severity then end time, each with product pill, FIR or
  centre and sequence, valid-to with hours left, and a decoded one-line summary
  (`LiveMapActiveWarnings.tsx`, FR-080). [Corpus: product §F37]
- Live map Health overlay (default off): reads
  `GET /api/v1/station-health?window=6h&icao=<visible ICAOs>&limit=5000` in
  chunks of 50, adds a Grade column, colours station chips by grade, and adds
  Station silent cards to the warnings strip (FR-080, TC-F37-022).
  [Corpus: api]
- Station health per-station filter: station search box with debounced
  typeahead (`GET /api/v1/station-health/stations?q=&limit=`), list route
  `icao` and `q` params that filter the registry before grading, stat tiles
  (stations graded, grade mix, below ICAO 95 %, silent stations), matrix row
  click, and a full-width station panel with grade tiles per window, a 30-day
  METAR availability sparkline from
  `GET /api/v1/station-health/{icao}/series?metric=&window=&bucket=`, nine
  Tier 1 dimensions, products, Tier 2 flags, and top issue codes; `?station=<ICAO>`
  opens the panel on load (`StationHealthStationPanel.tsx`, FR-081,
  TC-SH-016 to TC-SH-020). [Corpus: product §F39] [Corpus: api]
- Station health detail windows expose `tier1_dimensions`, `tier2_counts`, and
  `grading_profile` (FR-081). Per-(icao, metric, bucket) series caching is a
  follow-up. [Corpus: api]

### Changed
- A SIGMET that places its area by a radio beacon, such as `FROM SRQ`, no longer waits for a
  download. The beacon and airport locations ship with the app, and `make update-reference-locations`
  refreshes them. Before, the first such report after each restart downloaded 4.5 MB, and that API
  copy answered nothing else until the download ended (D-049). [Corpus: product §F6]
- **A check, decode or conversion no longer waits for another server.** The name of a station came
  from OpenAIP during the request, and that API copy answered nothing else until OpenAIP answered.
  The names now come from the airport list that ships with the app, so a name can read differently:
  SBAT is "Piloto Osvaldo Marques Dias Airport", not "ALTA FLORESTA". The API no longer reads
  `OPENAIP_API_KEY`. The download of the sign-in keys no longer stops other requests (D-051).
  [Corpus: product §F3] [Corpus: product §F9]
- The answer of `POST /api/v1/convert` has a `Server-Timing` header with the time of each step, and
  `/metrics` has `conversion_step_duration_seconds`, so a slow conversion shows which step was slow.
  [Corpus: api]
- IWXXM Schematron now runs on a full XSLT2 engine (SaxonC-HE through `saxonche`,
  with the SchXslt compiler). Every official rule is evaluated, so a valid file
  reads "Passed" again instead of "Partly checked", and faults the Rust engine
  could not check are rejected with the rule named (for example a non-operational
  report with no reason, or a link that is not in its WMO code list). Code lists
  are read from local files only; IWXXM 3.0.0 uses the 2021-2 lists (D-035). The
  Rust engine stays as the fallback.
  `GET /health` is `healthy` only with Saxon, and the API and worker images fail
  to build when Saxon cannot compile the rules (TC-VAL-SAXON-001 to
  TC-VAL-SAXON-006, TC-VAL-STRICT-008). The images grow by about 109 MB.
  [Corpus: product §F2] [Corpus: tech-spec] [Corpus: env]
- An address that is not a page now shows Page not found with HTTP 404. Before,
  every address returned the Convert page with HTTP 200 (`nginx.conf`).
  [Corpus: system-spec §Page URLs]
- Live map controls fold into one wrapping row with right-aligned status text;
  one short line replaces the two intro paragraphs. The station card opens with
  a 2 x 4 key-value grid, Latest METAR / TAF blocks, chip row, and action row
  (FR-080). [Corpus: ui-style]
- Station health metric definitions and grade rules move into one details
  drawer (FR-081). [Corpus: ui-style]
- Live map station view sticks. The open drill-down card survives the
  bounds refetch after the fly-in and the 60 s refresh: a refresh with
  identical places no longer repaints, and when places change the card is
  reopened on the new layer without a second pan (BUG-2026-12-08,
  TC-F37-019). [Corpus: tests]
- Live map popups open centred in the map pane. After a station marker, a
  same-station cluster, or an area shape opens its popup, `centerPopup` pans
  the map once to the popup midpoint (`map.panBy`, animated); Leaflet
  `autoPan` and `keepInView` stay off (FR-078). [Corpus: product §F37]
  [Corpus: ui-style]
- Live map Stations mode clusters by ICAO location-indicator prefix: ICAO
  region (first letter; NAM, CAR, SAM, EUR/NAT, AFI, MID, APAC) at zoom < 4,
  ICAO sub-region (two-letter prefix; contiguous USA `K` split geographically)
  at zoom 4 to < 6, and station chips at zoom >= 6. A cluster chip click zooms
  to its bounds; area products draw at every zoom
  (`liveMapIcaoRegions.ts`, FR-079). [Corpus: product §F37] [Corpus: system-spec]
- Station health is station-by-station with Tier 1 WMO/ICAO dimensions
  (availability, T2I-observed timeliness, TAC/IWXXM validity, Annex 3 rule
  conformance), source citations, CAR/CMO profile v1, schedule registry
  (missing → grey), and Schematron commit on scores
  (`EV-f39-station-health-metrics`). [Corpus: product §F39]
  [Corpus: docs/station-health-grading.md]
- Shell primary nav: **Live map** and **Station health** sit rightmost and show
  a compact **Beta** badge; other primary tabs have no nav beta
  (`EV-beta-nav-f37-f39`). [Corpus: product §F37/F39] [Corpus: ui-style]

### Removed
- **Breaking:** The national profiles are gone: the United States, Canada, Australia, New Zealand,
  the United Kingdom, Brazil, Korea, Japan, India, Hong Kong, US military and Latin American TAF.
  `ICAO_2025` is the only profile, and any other name is an error. The converted IWXXM of ICAO
  reports does not change. National remarks are still read, and a note or a warning says what
  the IWXXM leaves out (FR-012, FR-018 to FR-022, FR-070). [Corpus: product §F6] [Corpus: domain]
  - TAC checks no longer pick national rules by station. The errors `US_TAF_BECMG_FORBIDDEN` and
    `US_TAF_TEMPO_MAX_4H` and the notes `REMARK_US_EXTENSION` and `CA_*` are gone.
  - TX and TN after a change group stay a note at 12 stations: KBIX, KCVS, KDOV, KGRK, KNID, KNYL,
    KPOE, KSZL, SEQM, SKBO, SKBQ and SVMI. This is now also true inside a bulletin.
  - The answer of `GET /api/v1/live-check` has no `profile`. US and Canadian stations convert under
    ICAO there too. [Corpus: api]
  - `tac2iwxxm` loses the modules `profiles.iwxxm_us`, `profiles.ca_eccc`, `exchange_output`,
    `ca_collect_packaging`, `ca_ops_corpus`, `convert_allowlist`, `convert_resolve`,
    `code_list_policy` and `models.exchange`; `convert(report_variant=)`,
    `convert.resolve_propagate_residuals_to_remarks` and
    `conversion_schema_blocks.schema_blocks_for_national_line`; from `models`, the classes
    `HailstoneSize`, `LightningSector`, `MscFilenameParts`, `ObservedLightning`,
    `ProfileOutputSpec`, `PropagateResidualsConfig` and `SkyLevel`; from `profile_registry`, each
    national constant and the helpers for wire ids, versions and report variants. It no longer
    needs `hydra-core`.
  - `tac-validate` loses the modules `lint_profile_catalog`, `inherit_resolve`,
    `station_scoped_policy`, `dual_profile` and `code_list_policy`; `prefer_station_profile`,
    `lint_with_profile(icao=)` and `lint_profile`; from `profiles`, each national constant and
    helper, `SUPPORTED_PROFILES` and `effective_lint_profile`.
  - `iwxxm-validate` loses each `ca_*`, `code_ca_*` and `code_list*` module, the `iwxxm-us` and
    `iwxxm-ca` schemas with their path helpers, `StageResult`, `ValidationReport.stages`,
    `xsd.validate_xsd_at_path`, `validate_levels.catalog_roots`, the argument `product` and the
    options `--product` and `--extensions`.
  - `metar-shared` loses `inherit_factory` and `inherit_factory_types` with their exports, and
    `HTTP_BUNDLE_NAMES` and `HTTP_BUNDLE_REQUIRED_FIELDS`.
- **Breaking:** The API is small JSON now. `/convert`, `/lint-tac`, `/decode-tac` and
  `/validate` take JSON in place of form fields, with few inputs: `tac`, `product`, and for
  convert `iwxxm_version`, `heading` and `date`. `/convert` still takes files. Any other input
  gets 422 with its name. `/convert-bulletin`, `/rule-catalogs` and `/selection-options`
  answer 404 (37 operations become 34): `/convert` finds the heading of a bulletin itself.
  Old and new names: `manual_text` is `tac` (`iwxxm` on `/validate`), `bulletin_date` is
  `date`, `ahl`, `bulletin_id` and `issuing_center` are `heading`, `results[].content` is
  `reports[].iwxxm`. The inputs for profiles, national remarks, preview, strictness,
  validation level, log level and nil reasons have no replacement, and the two lists have no
  filters. IWXXM 3.0 and 2021-2 are refused. A report that cannot be converted is a 200 answer
  with `ok` false. Every error has `code`, `message` and `hint`. The full table is in
  `docs/api-contract.md`, "Removed inputs" (FR-105, D-038, TC-API-001 to TC-API-004).
  [Corpus: api] [Corpus: fr FR-105]
- The migration `20261228_0046` deletes the table `tac_library_assets` and its rows for good.
  Back up first if any row matters.
- **Breaking:** Dissemination and WIS2 setup are gone from the app and the API. The pages
  `/dissemination` and `/wis2-setup` show "Page not found" (HTTP 404); 18 operations under
  `/api/v1/dissemination/*` and `/api/v1/wis2-setup` answer 404 (55 operations become 37).
  Convert and Results no longer have a Send button; Preferences no longer has a default
  channel and format. The setting `RATE_LIMIT_DISSEMINATION_PER_MIN` is gone. WIS2 can
  come back later as new work (FR-096, FR-097, FR-102, D-037, TC-ROUTE-004).
  [Corpus: api] [Corpus: fr FR-102] [Corpus: dissemination-posture]
- The migration `20261228_0045` deletes four tables and their rows for good: bulletin
  station defaults, the address book, drafts and WIS2 setup. Back up first if any row matters.
- **Breaking:** 78 unused API operations are gone and answer 404 (133 operations become
  55): `/profiles/*`, `/exchange-admin/*`, `/eval/jobs*`, `/quality-metrics*`, `/privacy/*`,
  `/translation/*`, `/validation/*`, `/convert-zip`, `/ingest-collect`, `/ingest/mass`,
  `/schema-status`, `/stations/{icao}`, and the unused Live map, Station health and work
  session reads. `POST /convert` no longer takes `conversion_template_id`, and
  `DELETE /account` no longer takes `client_id`. The list and the routes to use instead
  are in `docs/api-contract.md` (FR-102, D-037). [Corpus: api] [Corpus: fr FR-102]
- The migration `20261228_0044` deletes ten tables and their rows for good: profile
  presets, overlays, rule packs and templates, evaluation jobs and results, privacy
  consent, usage events and error reports. Back up first if any row matters.
- Usage analytics, error reports and the consent prompt are gone from the app. Privacy
  is a plain page that says what is stored (FR-049). [Corpus: ui-style]
- Settings that nothing reads any more: `MASS_INGEST_*`, `RATE_LIMIT_MASS_INGEST_PER_MIN`,
  `PRIVACY_*`, `RATE_LIMIT_PRIVACY_*`, `LIVE_MAP_EVAL_REFRESH_ENABLED`,
  `PROFILE_OVERLAY_HMAC_SECRET`, `AWC_STATIONS_TTL_SEC`, `AWC_MAP_DATA_API_TTL_SEC`,
  `OURAIRPORTS_RUNWAYS_TTL_SEC`.

### Fixed
- The public rate limit works again. Routes added with `include_router` had no limit, so
  convert, lint-tac, decode-tac and validate never answered 429. Each path under `/api/` now
  allows `RATE_LIMIT_PUBLIC_PER_MIN` requests per minute for each API key and IP address. The
  default is now 120; it was 60. A signed-in user has 1000 for each path
  (`RATE_LIMIT_SIGNED_IN_PER_MIN`), counted for the user and not for the address.
  `/health` has no limit (NFR-007, TC-API-006). [Corpus: api] [Corpus: env]
- `POST /api/v1/convert` answers 400 `unreadable_file` for a gzip file that is cut or damaged. It
  answered 500 (TC-API-005). [Corpus: api] [Corpus: fr FR-105]
- A TAF, SIGMET or AIRMET that starts tomorrow is no longer dated one month back. On 15 December,
  `1600/1706` gave 16 to 17 November; it now gives 16 to 17 December. A TAF that starts on day 31
  no longer fails on 30 December. Change groups, temperatures, cancelled periods and the time of
  the next advisory follow the same rule. Observation times do not change.
  [Corpus: product §F6] [Corpus: domain]
- The placeholder file of a failed translation has three corrections. A quote in the remark of a
  test or exercise no longer makes the XML malformed, and this also affected some reports that did
  convert. The valid period uses the dates nearest to the bulletin date, so it can cross into the
  next month. The advisory centre keeps its whole name: `BUENOS AIRES` was cut to `BUENOS`.
  [Corpus: product §F6] [Corpus: domain]
- A SIGMET or AIRMET that names a US radio beacon no longer gets a place in another country.
  `FROM OKC` was in Japan, `FROM CLE` in Spain and `FROM SLC` in Slovakia. The beacon file now has
  US beacons and Canadian VORs only. A beacon that is only in another country is now unknown, and
  the report keeps its text as not translated. The checked-in positions of OBH, FSD, MSS, OKC and
  SLC are corrected from FAA data (D-050, TC-SPEED-004). [Corpus: product §F6] [Corpus: data-integrations]
- Station health: Needs action now lists every result below the target. It stopped at 20, so a
  station such as TTPP could be missing with no sign of it. [Corpus: product §F39] [Corpus: fr FR-095]
- A SIGMET or AIRMET with `TEST` after the FIR or CTA name is now marked non-operational, for
  test. It was marked operational. A message that ends at `TEST`, `EXER` or `THIS IS A TEST
  SIGMET, PLEASE DISREGARD` is now a short valid report, not a failed translation. When the
  translation of any marked test or exercise fails, the IWXXM keeps the marking (TC-F6-037,
  D-036). [Corpus: product §F6] [Corpus: domain]
- An advisory with `STATUS: EXER` is now marked non-operational, for exercise. It was marked
  operational (TC-VAL-STRICT-024). [Corpus: domain]
- A METAR or SPECI bulletin with no trailing `=` converts again when the bulletin fields are
  set. It gave HTTP 400 `empty_bulletin`. Two reports with no `=` between them stay two reports
  (TC-VAL-STRICT-023). [Corpus: api] [Corpus: product §F6]
- Space weather advisory and VONA text no longer disappears on conversion. `FCST SWX +6HR:`
  is read as `+6 HR`. The IWXXM now has the longitudes of a band (`HNH E120-W060`), levels
  such as `FL300-450`, each effect, and an ash height given as a flight level. A forecast after
  the end of a month is in the next month. `NO VA CLD PRODUCED` no longer stops the
  translation of a VONA. A bad group is a nil, and a `TAC_TEXT_LEFT_OUT` warning quotes the
  text (TC-VAL-STRICT-022). An intensity that the advisory does not give is no longer `MOD`.
  An untranslated VONA is now valid IWXXM: the schema gives a VONA no
  `translationFailedTAC` attribute, so its `remarks` hold the TAC.
  [Corpus: product §F28] [Corpus: product §F32] [Corpus: domain]
- METAR and SPECI text no longer disappears on conversion. The IWXXM now has every
  runway visual range, wind shear, sea temperature with sea state or wave height, vertical
  visibility (`VV002`), clear sky (`SKC`, `CLR`), clouds with solidi (`///015`, `//////CB`),
  wind above 99 KT, `M1/4SM`, and the wind and clouds of a trend. A trend after midnight
  is on the next day. A bad group no longer stops the report: the value is a nil, and a
  `TAC_TEXT_LEFT_OUT` warning quotes the text. The same warning quotes text with no place in
  the IWXXM, such as runway state, a fourth weather code and a fifth cloud layer
  (TC-VAL-STRICT-021). A station such as `K05U` no longer gets an ICAO indicator, which the
  schema rejects. A preview with a bad wind or temperature group stays not ok, now with
  `MISSING_WIND` or `MISSING_TEMP_DEWPOINT`. A `"` in an untranslated report no longer makes
  broken XML.
  [Corpus: product §F15] [Corpus: product §F20] [Corpus: domain]
- TAF text no longer disappears on conversion. The IWXXM now has `PROB30` and `PROB40`
  groups with no `TEMPO`, the `TX` and `TN` temperatures, `NSW`, the wind of a change
  group with `CAVOK`, wind above 99 KT (`240P99KT`) and `BKN///`. A change group in the
  next month gets that month. `NIL` or `FM` in a remark no longer changes the forecast,
  and a second report is no longer mixed into the first. A `NIL` report has no period,
  and a TAF with no wind or cloud says so with a nil. Text with no place in the IWXXM
  gives a `TAC_TEXT_LEFT_OUT` warning that quotes it: remarks, wind shear, turbulence
  and icing groups, a fourth weather code, a fifth cloud layer (TC-VAL-STRICT-020).
  [Corpus: product §F20] [Corpus: domain]
- SIGMET and AIRMET text no longer disappears on conversion. The IWXXM now has the
  forecast position (`FCST AT 1600Z WI ...`), limits in feet and metres (`SFC/9000FT`),
  `FL180/FL240`, observed and forecast times, movement and limits of ash clouds, any
  volcano name, areas given by four sides, `WI 60KM OF LINE` and two lines, the letter
  of the sequence number (`A3`, not `3`), the region that ash moved to, and AIRMET
  surface visibility, cloud and wind. An AIRMET names the region as the TAC does. Text
  that still has no place in the IWXXM gives one `TAC_TEXT_LEFT_OUT` warning that quotes
  it and gives its position, for example the speed of `MOV E 10-15KT`, or a movement
  next to a forecast position (rule SIGMET-7). US-only text (affected states, AIRMET
  outlook, freezing levels) is not written, so the IWXXM is valid (TC-VAL-STRICT-019). [Corpus: product §F23] [Corpus: product §F24]
  [Corpus: domain]
- Converted IWXXM now meets official Schematron rules that the validator did not
  check before. Every `gml:id` is `uuid.` plus a version 4 UUID, derived from the
  TAC so the same TAC gives the same XML, and in-file links follow
  (`Common.BasicReport-3`). A translated or failed report carries all five
  translation attributes, empty when there is no heading or centre
  (`Common.Report-1`); a failed METAR or SPECI has its elements in schema order.
  Space weather advisories write code-list locations only (`DAYSIDE` in 2025-2,
  `DAYLIGHT_SIDE` before), regions given by coordinates, and the 2023-1 structure
  for IWXXM 2023-1. Volcanic ash advisories for IWXXM 2023-1 write
  `summitElevation` and status `IDENTIFIABLE` (D-034, TC-SCH-FULL-001 to
  TC-SCH-FULL-005). [Corpus: domain] [Corpus: product §F6]
- Pages no longer show owner to-dos such as "[Confirm with CMO]" (Live map, Live feed,
  Station health, Sign in). The Station health target now
  reads "provisional" and the CMO criteria "not set up", on the page and in the audit
  report (TC-UIR-COPY-001). [Corpus: ui-style] [Corpus: product §F39]
- CI jobs no longer receive the `DATABASE_URL` secret. The browser jobs wrote convert
  statistics to the hosted database it points to on every run. The API log names only
  the database host (TC-CI-DB-001). [Corpus: ops] [Corpus: env]
- `POST /api/v1/validate` lists XSD or Schematron under `layers_failed` when that
  check rejected the file. Both stayed under `layers_passed`, so the page showed a
  tick on a failed step. Convert and Results now also show the XSD or Schematron
  message that rejected the file (TC-VAL-STRICT-012). [Corpus: api]
- Schematron no longer rejects a report whose temperature, dew point or pressure is
  missing. The Rust engine could not read `xsi:nil`, so rules for units fired on nil
  values and Convert said "Not valid" (TC-VAL-STRICT-014). [Corpus: product §F2]
  [Corpus: product §F13]
- IWXXM validation no longer reports checks that did not run. XSD now runs strictly
  on every server from local schema copies (IWXXM-US extensions included for the
  `iwxxm_us` profile), and the API and worker images build the Rust Schematron
  validator. `GET /health` adds `schematron_available` and answers 503 in the
  images when the validator is missing (`REQUIRE_NATIVE_VALIDATOR`). Convert and
  Results say "Passed" only when both checks ran in full; otherwise "Not fully
  checked" or "Partly checked" with the number of Schematron rules not evaluated.
  Strict XSD found converter output that was not valid, now fixed: VONA duration,
  contacts, remarks and next notice; VA SIGMET limit order; METAR/SPECI NSC and NCD
  cloud; SWXA duplicate ids; VAA volcano without an eruption date
  (TC-VAL-STRICT-001 to 011). [Corpus: product §F2] [Corpus: product §F13] [Corpus: api]
- Advisory dates follow the time of conversion. A TCA / VAA / SWXA / VONA
  `DTG` (and `NXT ADVISORY` / `NXT MSG`) written as `DD/HHMMZ` without the year
  used to fail conversion; it now resolves like METAR / TAF day stamps from the
  `bulletin_date` anchor, else the current UTC date
  (`tac2iwxxm.time_anchor.short_dtg_to_iso`). Explicit `YYYYMMDD` stamps are
  kept as written, so WMO A2-2 still converts to 2004 and the golden parity
  gate is unchanged. The workbench re-dates advisory demo bodies on load
  (`redateAdvisoryExample`) so the official samples no longer show 2004 / 2020 /
  2024 dates in the preview. [Corpus: product §F26/F27/F28/F32] [Corpus: domain]
- A TAF visibility in kilometres (`30KM`) is written in metres, as in a METAR. It had a
  unit that does not exist, which full Schematron rejects (TC-VAL-STRICT-025).
  [Corpus: product §F20]
- Conversion takes less time again. It no longer writes an explanation of each group only
  to throw it away, and the rule matcher, the hazard patterns and the check for lost
  groups no longer repeat work. [Corpus: product §F6]
- Conversion is as fast as before the UUID element ids again: about half the time per
  report. The `NNNN` guard ran two slow patterns over every document, and the id pass
  read it three times. Output is unchanged (TC-EV047-006). [Corpus: product §F6]
- A VONA `DUR` value that is not wholly days, hours and minutes, such as
  `DUR: ONGOING` or `DUR: APPROX 2HR`, is left out of the IWXXM, and a
  `VONA_DUR_UNREADABLE` warning names the text. Conversion still succeeds. Days are
  now read, so `DUR: 1 DAY 2HR` gives `P1DT2H` and not `PT2H`
  (TC-VAL-STRICT-013). [Corpus: product §F32]
- VAA and TCA lines no longer disappear on conversion. The converter now reads the
  forms that centres send: `+6HR` and other forecast hours, labels split over two
  lines, `NOT AVBL` and `NOT PROVIDED`, elevation in feet, wind in knots, `EST VA`,
  ash not identifiable (with layer winds), times without `Z`, `NO FURTHER ADVISORIES`
  and "issued by" times. A value the TAC says it does not have is written as nil, as
  in the WMO examples. Text that still cannot be read gives a `VAA_LINE_UNREADABLE`
  or `TCA_LINE_UNREADABLE` warning that quotes it. A forecast day in the next month
  now gets that month (TC-VAL-STRICT-015 to TC-VAL-STRICT-018).
  [Corpus: product §F26] [Corpus: product §F27] [Corpus: domain]
- Live coverage gaps left after #1804: a scheduled **Live Canary** workflow
  (`live-canary.yml`, every 6 h) probes staging and production between deploys
  and keeps one auto-closing `live-canary` issue per host; **Staging smoke** now
  first asserts the frontend shell serves the deployed commit
  (`<meta name="deploy-mark">` from `VITE_FRONTEND_DEPLOY_MARK`, which the
  frontend Dockerfile previously dropped) so a stuck rollout cannot pass smoke
  on the previous release; retried-then-passed Playwright tests are annotated
  by `scripts/ci/check_playwright_flaky.py` and live reports are kept 30 days;
  the always-red legacy `e2e-tests.yml` workflow is retired. Every live run
  now writes a `live-eval-summary-<host>` artifact and the **Live evals PR
  comment** job shows the latest staging and production outcomes on each PR;
  live smoke jobs pass `SUPABASE_URL` so `ADMIN_*` login cases run instead of
  skipping (NFR-023 / EV-043 / TC-F30-012). [Corpus: tests] [Corpus: ops]
- CI reported the stage gate green while the recorded live suites failed by hand:
  **Staging smoke** now also runs `make test-live-bulletin` and
  `make test-live-e2e` (Playwright against `app.staging`, report artifact
  `playwright-live-staging-report`), and **Production smoke** runs the same
  suites after prod Deploy and on every push to `main` (artifact
  `playwright-live-prod-report`). The Playwright site-terms storage state moved
  from a fixed `apps/e2e/test-results/` file to a per-base-URL path under the OS
  temp dir so concurrent staging/prod runs no longer overwrite each other's
  seeded origin (#1804, NFR-023 / EV-043 / TC-F30-012). [Corpus: tests]
  [Corpus: ops]
- Escape did not dismiss the Convert Help checklist on second open (and at times
  Privacy settings) on live hosts (#1805). Radix `DismissableLayer` registers a
  dialog in a passive effect and only treats itself as the top layer after a
  follow-up render commits; an Escape in that window was ignored. `ui/dialog.tsx`
  `DialogContent` now closes on an Escape that no layer claimed
  (`EV-dialog-escape-dismiss`). [Corpus: product §F7/F22] [Corpus: ui-style]
- Prod Live map showed tiles but **No reports in this view** because CD enabled
  `metar-map-translator` only for staging namespaces; prod cache stayed empty
  (`places: []`). Rollout fills the cache on all namespaces: scale the translator
  when it exists (replicas via Deployment patch, not `kubectl scale`), otherwise
  set API `LIVE_MAP_REFRESH=1` (SA cannot create Deployments or patch
  `deployments/scale`). Prod overlay pins kept (`HF-live-map-still-broken`).
  [Corpus: product §F37] [Corpus: ops]


- E2E Map Guard lacked Auth bootstrap secrets that `ci-cd` e2e-smoke inherits, so
  TC-EV060-1006 register/logout stubs failed while F37 Live map specs still passed;
  map-guard now injects the same Supabase publishable/URL env as smoke, and Full
  Playwright locators track Preferences-page / ICAO-baseline UI
  (`HF-e2e-map-smoke-promote-1771`). [Corpus: product §F37/F39] [Corpus: tests]
- Station health list omitted false F / 0% rows for stations with no observations
  in the selected window; cadence availability applies only when ingest coverage
  is dense enough so convert samples are not crushed to ~0%
  (`EV-station-health-loading`). [Corpus: product §F39]
- Live map (`GET /api/v1/live-map`) was missing the API-key exemption prefix match
  when `API_KEY_REQUIRED=true`, so markers failed with 401; exempt
  `/api/v1/live-map` (and eval subpaths). Playwright F37 green/red smoke plus
  push+schedule map-guard workflow (`HF-live-map-not-working`).
- Guyana residual: catalog `UNKNOWN_ICAO` (F3 soft-warn) in ISSUE_CATALOG /
  Code names examples; live IWXXM path uses the same Failed-TAC cue resolver
  as hard convert (`EV-guyana-residual-catalog-cue`).
- Guyana stage closeout (`EV-guyana-stage-closeout`): SPECI bulletin split
  accepts regional SA* AHL (e.g. SAGY31); `/validate` convert-first forwards
  `product=` for TAF/SIGMET; `layers_run` reports package XSD/Schematron when
  requested; convert `raised_severities` intersects policy with present issue
  severities; offline codelist alias maps `306/4678` →
  `AerodromePresentOrForecastWeather` (no false `CODELIST_NOT_FOUND`);
  hard-convert `TRANSLATION_FAILED` surfaces the Failed-TAC cue; decoding
  library entries include INVALID_AHL / SA / SP / TRANSLATION_FAILED /
  UNKNOWN_ICAO / METAR tokens.
- Backend tests outside `tests/unit` now run in CI (`make test-integration-backend`)
  and a skip there fails the job. Before, no job ran most of them, and they skipped
  silently when schemas or sample data were missing (TC-QV-013). [Corpus: tests]

### Added
- Convert operator UX (TT feedback): explicit **Passed** status aligned across
  result card, validity strip, toast helpers, and conversion log seeding;
  version-pinned Convert tutorial (script, shot list, Help player) plus first-run
  step prompts; live issue locate with honest no-span notice; Multiple TAC
  reports mode with mandatory `====` delineators; single-download WMO-style
  TAC+IWXXM(+meta) zip bundle; glossary tokens VCSH/CNL/MOV/SPECI/COR/AUTO
  (`EV-tt-passfail-tutorial-highlight-multi`).

### Removed
- Wire aliases `annex3` → `ICAO_2025` and `iwxxm_us` → `US_FAA_NWS` after the
  2026-10-31 cutover ([#1025](https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/1025)).
  Callers must use canonical semantic ids. Internal emit keys are unchanged.

### Added
- Official IWXXM pin catalog + fetch/verify pipeline for Schematron and matching
  XSD (`config/schemas/iwxxm-official-pins.json`, `make fetch-iwxxm-schemas`).
  Shared quality-bar regression for pins `3.0`, `2021-2`, `2023-1`, `2025-2`
  ([#1709](https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/1709)).

### Changed
- Schema acquisition SoT is the official pin catalog (fetch at build/runtime);
  `vendor/schemas/` remains optional materialization only (FR-077 / NFR-016).
- Shell nav and Live map page chrome use **Live map** (was Decode visuals).
  Test id `shell-nav-visuals` is unchanged.
- Convert product-shaped translation failures (SIGMET/AIRMET structural parse
  fails, unknown VOR) emit `@translationFailedTAC` quarantine XML instead of
  empty convert; live-map eval labels them `TRANSLATION_FAILED` (not
  `iwxxm_skip`) ([#1563](https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/1563)).

### Packages
- Wire `packages/dissemination` for PyPI as **`iwxxm-dissemination`** `0.1.0`
  (import path remains `dissemination`; tag `iwxxm-dissemination-v*`).

## 2026-11-12 — Production release

Promote `stage` → `main` after staging validation since the 2026-11-05 cut
(`d9254709` tip). Live-eval provenance unchanged from the prior cut: session
`live-tac-eval-30d-2026-11-04-eve` (5996 reports; convert 5995/5996 ok; IWXXM
validate 5994/5996 ok). Family quality packs + Staging smoke green on tip.

### Added
- Decode visuals full-page map parity (F37)
  ([#1617](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1617)).
- Code names dictionary operator tab
  ([#1616](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1616)).
- Plain-language docs spine + config / deploy / SBOM / OpenAPI relocates
  ([#1597](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1597)–[#1604](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1604),
  [#1612](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1612)–[#1613](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1613)).
- Exact-pin Python and JS workspace dependencies
  ([#1605](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1605)–[#1608](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1608)).

### Changed
- Rename `metar_auth` package to `auth` (M4)
  ([#1614](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1614)).
- Strip tracking IDs from CI and test naming
  ([#1610](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1610)).
- CalVer CD docs story for DOKS + GHCR + PyPI
  ([#1589](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1589)).

### Fixed
- Convert chrome / drawer / CodeMirror / E2E locator hardenings after the
  2026-11-05 promote
  ([#1575](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1575)–[#1584](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1584),
  [#1591](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1591)–[#1600](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1600),
  [#1615](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1615)).
- Sticky Recent work rail and Live decode drawer fill
  ([#1594](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1594),
  [#1596](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1596)).

### Packages
- **none** — keep publishable pins already on stage:
  `tac2iwxxm` / `tac-validate` / `iwxxm-validate` **2026.11.5.1**,
  `tac-decoding` **2026.11.5** (no new PyPI bump this promote).

### Deploy
- Release-prep on `stage` before promote; Staging smoke must be green on tip.
- After `stage` → `main` merge + tip CI green: tag `v2026.11.12-deploy` for prod
  (API / WebApp / worker Docker via GHCR `main-latest`).
- PyPI: no new package tags this promote (see Packages above).

## 2026-11-05 — Production release

Promote `stage` → `main` after staging validation since the 2026-09-22 cut.
Live-eval provenance: session `live-tac-eval-30d-2026-11-04-eve` (5996 reports;
convert 5995/5996 ok; IWXXM validate 5994/5996 ok).

### Added
- STE user guide under `github-wikia/` with Wiki link map and example journeys
  ([#1570](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1570),
  [#1571](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1571)).
- Canonical XML primary-name layout DX façade tests
  ([#1569](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1569)).
- Partial decode mapped to TAC warning ()
  ([#1567](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1567)).
- Live residual remark / non-RMK decode conventions for METAR, SPECI, TAF, SIGMET
  ([#1547](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1547)–[#1550](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1550)).
- Regional dialect profiles, severity ladder / Strict UI, promote-eval metrics
  guidance, and denser live-map / Convert operator UX (see 2026-11-02 stage tip
  and mid-window UX PRs).

### Fixed
- TAF emit residuals: CAVOK surface wind, P6SM/SM visibility, SKC/NSC/VV cloud
  ([#1524](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1524)–[#1530](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1530),
  [#1553](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1553)/[#1559](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1559)).
- US convective SIGMET `analysisCollection`, DVLPG AREA qualifier, WST VOR seeds,
  Hydra parallel-convert serialize
  ([#1526](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1526),
  [#1531](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1531)–[#1536](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1536)/[#1546](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1546),
  [#1554](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1554)/[#1560](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1560),
  [#1557](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1557)/[#1565](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1565)).
- SIGMET/AIRMET minimum header lint skeleton
  ([#1564](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1564)/[#1566](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1566)).
- Supabase advisors fail-closed + staging-env Sync targeting (2026-11-02 tip).

### Packages
- `tac2iwxxm` **2026.9.22 → 2026.11.5**
- `tac-validate` **2026.9.22 → 2026.11.5**
- `iwxxm-validate` **2026.9.22 → 2026.11.5**
- `tac-decoding` **2026.9.22 → 2026.11.5**

### Deploy
- Release-prep on `stage` before promote; Staging smoke must be green.
- After `stage` → `main` merge + tip CI green: tag `v2026.11.05-deploy` for prod
  (API / WebApp / worker Docker via GHCR `main-latest`).
- PyPI tags (OIDC): `tac2iwxxm-v2026.11.5`, `tac-validate-v2026.11.5`,
  `iwxxm-validate-v2026.11.5`, `tac-decoding-v2026.11.5`.

## 2026-11-02 — Stage tip (UX density + Supabase staging)

Stage tip `8ee3372e` after the merges below. Staging only; not a production promote.
Ops dual-ref detail stays in `docs/ops/env-sync-runbook.md` (already updated).

### Operator UX
- Live map shows an **Aviation Weather Center** credit near the newest-observation status
  ([#1514](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1514), `60c58ce7`).
- Results drawer keeps the title, Hide control, and tab strip fixed while tab bodies scroll
  ([#1515](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1515), `2e20bfb3`).
- Map station cards are denser: product/station header, observation-time select, TAC collapsed
  by default, and an explicit Send to converter
  ([#1516](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1516), `7f4c7bff`).

### Tests / CI / cleanup
- Downloads two-week dump lint regressions under `tests/bugs/live_tac_eval/`
  ([#1509](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1509), `28169ea4`).
- Stage and main pushes always run family quality packs (path filters no longer skip them)
  ([#1512](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1512), `c44029a0`).
- Removed unused `monitoring/` Grafana / Prometheus / Loki tree (never wired into compose,
  Makefile, or CI)
  ([#1511](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1511), `dd4df373`).

### Supabase
- CI advisors job on Sync workflow fails closed on lint `ERROR` (security + performance;
  health skipped when the API returns 404)
  ([#1513](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1513), `544709e6`).
- Existence-guarded advisor WARN hardening plus legacy-table RLS migrations (`014` / `015`)
  ([#1517](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1517), `c7580cc7`).
- Stage Sync and advisors target staging-env preview `zvfhtcxjopwuesrozpvu`; `main` stays on
  primary `ktvxijislbtgqapllmuk`
  ([#1518](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1518), `8ee3372e`).
- Staging-env was mirrored from primary; advisors **ERROR=0** there. Stage pushes apply Sync
  and advisors to staging-env only (not primary).

### PR-ready summary

Stage tip `8ee3372e` adds live-map AWC credit, sticky Results chrome, and denser map station
cards; Downloads dump lint regressions; always-on stage quality packs; removal of unused
`monitoring/`; and Supabase advisors CI with stage Sync pointed at staging-env preview
`zvfhtcxjopwuesrozpvu` while `main` keeps primary. Staging-env advisors report ERROR=0.

## 2026-09-22 — Release prep (YAML full configurability)

Full YAML configurability program on staging (epic #1226 / M1–M5): honesty matrix
all-full, emit maps, pin↔Schematron asserts, overlay DX.

### Added
- **Convert emit YAML** () for METAR/SPECI/TAF/SIGMET/AIRMET/VAA/TCA.
- **IWXXM pin↔Schematron** fail-closed checks on convert/validate (`PIN_SCH_MISMATCH`;
  soft-preview waived).
- **Matrix CI lock** TC-EVYFC-001 (all-full) and product row locks TC-EVYFC-005…008.
- YAML starter templates + `--check-overlay` DX smoke (M1).

### Changed
- Honesty matrix METAR…TCA × all engines → **full**.
- `scripts/pypi/bump_calver.py --all` includes **`tac-decoding`** (parity with publish workflows).

### Packages
- `tac2iwxxm` **2026.9.13 → 2026.9.22** (emit maps + pin↔SCH convert path)
- `tac-validate` **2026.9.13 → 2026.9.22** (detector/policy YAML full products)
- `iwxxm-validate` **2026.9.13 → 2026.9.22** (`pin_sch` + output policy)
- `tac-decoding` **2026.9.17 → 2026.9.22** (full product packs; first PyPI tag planned)

### Deploy
- Release-prep on `stage` before promote; Staging smoke must be green.
- After `stage` → `main` merge + tip CI green: tag `v2026.09.22-deploy` for prod.
- PyPI tags (OIDC): `tac2iwxxm-v2026.9.22`, `tac-validate-v2026.9.22`,
  `iwxxm-validate-v2026.9.22`, `tac-decoding-v2026.9.22` (requires Trusted Publisher for
  `tac-decoding` on first publish).

## 2026-09-13 — Production release

Staging-validated hardening since the 2026-09-10 cut (adv-load find/fix + beta UX verify).

### Fixed
- **Validation `content_type`** — `xml` / `iwxxm` on `/api/v1/validation/validate` run XML layers
  (not TAC ICAO/syntax); empty `layers: []` returns 400 for TAC and XML.
- **Locust entrypoint** — `apps/backend/tests/load/locustfile.py` exports User classes.
- **Staging resilience** — API replicas **2**, higher memory, ingress proxy timeouts **120s**.

### Changed
- Auth register payload when email confirmation is required (verify path).
- Beta profiles / zip uniqueness / UX polish; CMO Week 1 converter harden.
- Docs accuracy audit + CORPUS slim; research-token scan verify edges.
- UJ-053 e2e: assert Upload to Database absent.

### Packages
- `tac2iwxxm` **2026.9.10 → 2026.9.13** (CalVer; converter harden + related tests)
- `tac-validate` **2026.9.10 → 2026.9.13** (CalVer; research-token / rule edges)
- `iwxxm-validate` **2026.9.10 → 2026.9.13** (CalVer sync)

### Deploy
- Promote PR: [#1188](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1188) (`stage` → `main`).
- Staging tip before promote: `13682c2d` (release prep on `b9272b29`); Staging smoke green;
  post-fix adversarial plunge AC1–AC13 PASS (0% Locust failures @ 15u/3m).
- After merge + tip CI green: tag `v2026.09.13-deploy` to roll production.
- Optional PyPI tags after checklist: `tac2iwxxm-v2026.9.13`, `tac-validate-v2026.9.13`,
  `iwxxm-validate-v2026.9.13`.

## 2026-09-10 — Production release

Operator-facing and package improvements validated on staging since the 2026-09-04 cut.

### Added
- **Conversion profile presets** — Save and reuse semantic profile + IWXXM version presets
  (Alembic `20260907_0004`); share-bundle and glanceable profile catalog UX.
- **Profile-aware convert** — Report-variant selection, AU/NZ profile fixtures, and hardened
  profile catalog / quality metrics surfaces.
- **Workbench chrome** — Recent work, profile glance, exchange profile, StatusBanner tones,
  Convert&Send outline, and mobile/guest adversarial UX polish on staging.
- **Beta Dissemination / Send** — Operator dissemination surfaces marked beta with GitHub
  Issues feedback path ().

### Changed
- Fail-closed unsupported IWXXM migrate pairs.
- Hard-convert error surfacing, public app load retry, and conversion error-log persistence.
- Dissemination template request reuse; missing `sink_type` returns 422; session titles sanitized.
- Backend modularity (router/package splits) and security-scan CI gates from the tech-debt pass.
- Frontend coverage gate restored; METAR/SPECI quality fixture gaps cleared (EV-970).

### Packages
- `tac2iwxxm` **0.3.0 → 2026.9.10** (CalVer; profile convert / registry + fixtures)
- `tac-validate` **0.2.0 → 2026.9.10** (CalVer bump;)
- `iwxxm-validate` **0.2.0 → 2026.9.10** (CalVer bump;)
- Nightly TestPyPI workflow + `make pypi-calver-bump` (ops: Trusted Publishers / `testpypi` env)

### Deploy
- Promote PR: [#1172](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1172) (`stage` → `main`).
- Staging tip before promote: `ba4525f9` (Staging smoke green).
- After merge + tip CI green: tag `v2026.09.10-deploy` to roll production.
- Prod Alembic: apply through `20260907_0004` (profile presets + dissemination templates).
- Optional PyPI tags after checklist: `tac2iwxxm-v2026.9.10`, `tac-validate-v2026.9.10`,
  `iwxxm-validate-v2026.9.10`.

## 2026-09-04 — Production release

### Added
- **Conversion profiles** — Operator editor for rule packs and signed overlays (HMAC), catalog
  inspector, and convert with selected overlay (`overlay_id`). Journey UJ-072 / F7.w.
- **Dissemination ops** — Shell UI and JWT API for plans, audit, SQL mapping, and gateway health
  (EV-936 / UJ-071).

### Changed
- API Docker image bundles `docs/domain/profiles` so the ConversionProfile catalog serves in DOKS.
- DOKS Deploy rollout pins the `alembic-upgrade` initContainer to the same backend tag as `api`.
- Staging/prod `github-actions-deploy` Role can patch Secrets and create Jobs (ops).
- CI `on.push.tags` glob is `v*-deploy` so dotted tags like `v2026.09.04-deploy` start prod
  Deploy (the prior `v*-*-deploy` pattern did not match).

### Packages
- No publishable package semver bumps this promote (`tac2iwxxm` / `tac-validate` /
  `iwxxm-validate` remain **0.3.0** / **0.2.0** / **0.2.0**; coverage/tooling-only diffs).

### Deploy
- Promote PR: [#1142](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1142) (merged).
- Tag `v2026.09.04-deploy` was cut; prod Deploy for that cutover used `workflow_dispatch`
  because the old tag glob missed dotted dates (fixed above for the next cutover).
- Prod: Alembic `20260903_0003`; `PROFILE_OVERLAY_HMAC_SECRET` on prod `metar-api-secrets`.

## 2026-08-21 — Production release

Operator-facing improvements validated on staging, now promoting to production.

### Added
- **Quality metrics** — Browse official WMO IWXXM examples with match, residual, lint, and
  validate summaries (`/quality`), plus shareable detail pages with collapsible XML diffs.
- **Validation Issues Catalog** — New shell tab listing lint and IWXXM validation issues with
  plain-language descriptions, issue type, severity, and verified source links; supports
  sort/filter by category.
- **Readable IWXXM validate output** — Item-by-item decode rows on Validate IWXXM (aligned with
  other products), including optional segment/summary fields from the API.
- **AHL bulletin handling** — Decode and convert Traditional Alphanumeric Code bulletins that
  carry WMO abbreviated headings, with clear errors for malformed headings.
- **Workbench layout polish** — Product Type and Profile bars stay on one row at laptop widths
  with aligned controls.
- **Apex redirect** — `tac-to-iwxxm.com` / `www` permanently redirect to the operator app host
  (staging short host mirrors the same pattern).

### Changed
- Quality metrics compare XML with **W3C canonicalization** (fewer false diffs); IWXXM **2025-2**
  Schematron runs; schema-import warnings for 2025-2 addressed; diffs pretty-print for reading.
- Stricter **stage → production** gate: full unit suites, lint, typecheck, and full Playwright
  E2E (not smoke-only) required on the promote PR.
- Operator-facing UI, OpenAPI text, and client error messages stay free of internal planning
  jargon.

### Packages
- `tac2iwxxm` **0.2.4 → 0.3.0** (AHL-aware decode; minor: additive bulletin capability)
- `tac-validate` **0.1.3 → 0.2.0** (AHL helpers + catalog metadata; minor: new public APIs)
- `iwxxm-validate` **0.1.2 → 0.2.0** (C14N helpers + 2025-2 Schematron path; minor: new public APIs)

### Deploy
- Promote PR: [#1022](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1022) (`stage` → `main`).
- After merge + tip CI green: tag `v2026.08.21-deploy` to roll production.
- Staging tip before release prep: `61b2ccae` (Staging smoke green).
- Optional PyPI tags after checklist: `tac2iwxxm-v0.3.0`, `tac-validate-v0.2.0`,
  `iwxxm-validate-v0.2.0`.

### Provenance

| Topic | Tracking |
|-------|----------|
| Quality metrics tab / detail / C14N / 2025-2 | [#836](https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/836), [#988](https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/988), [#982](https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/982), [#980](https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/980), [#979](https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/979), [#987](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/987), [#989](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/989) |
| Apex → app redirect | [#948](https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/948) |
| Strip internal refs from operator/API copy | [#951](https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/951) |
| Pre-promote UX epic (decode, AHL, layout, catalog, CI gate) | [#1009](https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/1009), [#1010](https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/1010), [#1011](https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/1011), [#1012](https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/1012), [#1013](https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/1013), [#1014](https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/1014), [#1015](https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/1015), [#1016](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1016) |
| Validation Issues Catalog deepen | [#1017](https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/1017), [#1020](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/1020) |

## 2026-08-10 — Promote EV-048..EV-053 (`stage` → `main`)

### Added
- **EV-050 / F12–F15 / F20 / F23 / F24 / F28**: Offline WMO codes membership harvest +
  `tac-validate` Validated dual-profile lint (annex3 vs iwxxm_us); fixture matrix for
  RE*/cloud/phenomena/SpaceWx membership.
- **EV-051 / F30**: Tag-driven prod Deploy: `main` push runs full CI only; prod rolls on
  `vYYYY.MM.DD-deploy` (or `workflow_dispatch`).
- **EV-052 / F29 / M5 / F21**: Optional Sentry (API/FE/worker); Upstash-backed slowapi;
  openapi-typescript FE types + `openapi:check`; coverage inventory + ≥95 lines/stmts/funcs
  gates; quality sticky PR comment (product × profile).
- **EV-053 / M5**: Vitest **branches** ≥95 (FileConverter re-included); closes EV-052 branch
  waiver (#968).

### Changed
- **EV-048 / F7 / F21**: Strip internal doc refs (Corpus/ADR/EV/TC ids) from operator UI,
  OpenAPI descriptions, and client-visible error copy.
- **BUG-2026-08-10**: Remove DOKS ConfigMap mount over `work_session_service.py` (stale
  overlay caused staging `NameError: UUID` on work-sessions).

### Packages
- `tac-validate` **0.1.2 → 0.1.3** (WMO membership Validated + dual-profile).
- `tac2iwxxm` remains **0.2.4**.
- `iwxxm-validate` remains **0.1.2**.

### Deploy
- Promote PR `stage` → `main` (this release).
- Post-merge: tag `v2026.08.10-deploy`; optional PyPI `tac-validate-v0.1.3` after checklist.

## 2026-08-09 — Promote EV-043..EV-047 (`stage` → `main`)

### Added
- **F30 / EV-044**: Dedicated staging DOKS cluster + Postgres; dual-cluster promote path
  (Staging smoke + Staging gate); staging LB pin for Host-header probes.
- **EV-045**: Rust crates CI + maturin matrix for `tac2iwxxm` / `iwxxm-validate`;
  `make rust-check`.
- **EV-047 / M5**: Slim husky (`lint-fast` / `test-unit-fast`); Converter perf CI hard gate
  + committed baselines; Python package + per-file coverage ≥95% (incl. auth/worker).
- **EV-047 / F7**: Operator one-pager, handbook, and in-app Help (UJ-054).
- **Process**: Release-on-promote guidance (semver + CHANGELOG on `stage`, deploy/PyPI tags
  after merge); amend; Staging-gate advisory reminder.

### Changed
- **EV-046 / F15**: `tac-validate` catalog attribution prefers stable source URL
  (`codes.wmo.int` present → cite → cover).
- **EV-043**: Staging worker default replicas `0` on single-node staging.

### Packages
- `tac-validate` **0.1.1 → 0.1.2** (URL-first attribution).
- `tac2iwxxm` remains **0.2.4** (tests/CI only this window).
- `iwxxm-validate` remains **0.1.2** (Rust clippy/format only).

### Deploy
- Promote PR [#947](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/947) (`stage` → `main`).
- Post-merge: tag `v2026.08.09-deploy`; PyPI tag `tac-validate-v0.1.2` after checklist.

## 2026-08-06 — S047 EV-039 (F16 live local SQL e2e + teardown)

### Added
- **F16 deepen**: Compose mock-byoc Postgres/MySQL/SQL Server + SQLite file path; Playwright
  `TC-F16-LIVE-*` live BYOC upload; async write assert; teardown across integration/e2e/local.
- FE dependency pin: `js-yaml` ≥4.3.1.

### Docs
- Test-plan / journeys / tech-spec harness recipe for live SQL; feature-list §F16 EV-039 ACs.

### Deploy
- PR [#891](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/891) MERGED @ `fea30aba`; post-merge
  CD [31130303373](https://github.com/EMPIRIC2/TAC-to-IWXXM/actions/runs/31130303373); historical
  CLI tag `20260806224839-7df9f8f` during GHA outage; H0c/H1/H4–H5 re-verified 2026-08-08.
- Report: [evolve-report-EV-039.md](evolve-report-EV-039.md).

## 2026-08-07 — S050 EV-042 (Hide destinations + F33 mass ingest + work queue)

### Added
- **F33**: Secure mass folder/zip ingest (`POST /api/v1/ingest/mass`) with caps, sniff,
  zip-bomb guards, dedicated body limit; signed-in only.
- **F7**: Work-queue keyboard + batch convert controls for operator throughput.

### Changed
- **F16–F19**: Operator destinations UI hidden (`destinationsEnabled=false`), including
  Convert&Send, Disseminate, and Upload to Database. Restore tracked in [#898](https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/898).

### Deploy
- Live: [#899](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/899) @ `e3d1c7c8`; DOKS CD
  [31197264636](https://github.com/EMPIRIC2/TAC-to-IWXXM/actions/runs/31197264636); H0c/H1/H4–H5
  (mass) + UJ-051..053 6/6 PASS (`D-S050-13=1`).
- Report: [deploy-smoke.md](sessions/S050-remove-db-tools-operator-throughput/reports/deploy-smoke.md).

## 2026-08-06 — S048 EV-040 (Workbench lint UX + examples + prefs)

### Changed
- **F10**: Lint console lists each issue on its own line (no `+N more` truncation).
- **F7**: Convert keeps manual TAC input; **New TAC** label; action buttons above selects.
- **F7**: User preferences slimmed to display name + output extension.
- **F7.g**: Official AHL + WMO METAR A3-1 bulletin and IWXXM Collect NIL examples.
- **F15**: Lint catalog / API / FE show WMO–ICAO–IWXXM source attribution; RVR `U|D`
  tendency + AHL YYGGgg false positives fixed.

### Docs
- feature-list / api-contract / test-plan / evolve-decisions §EV-040.

## 2026-08-06 — S046 EV-038 (Epic #846 corpus residuals #849–#861)

### Added
- **F4 / F7**: IWXXM release-line SoT export → FE Latest/Previous picker (UJ-050 / #854).
- **F2 / F6 / F32**: VONA vertical-extent encode; VA-EGGX → `wmoPass`; SWXA A7-4/A7-5 samples.
- CI: codelist URI drift + iwxxm-us compat smoke workflows.

### Docs
- Release-line adoptability / coverage matrix residuals closed under epic #846.

### Deploy
- Live: [#890](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/890) @ `619a7ac3`; DOKS
  `20260806144346-619a7ac`; H1–H5 + UJ-050 PASS.
- Report: [evolve-summary.md](sessions/S046-iwxxm-corpus-residuals/reports/evolve-summary.md).

## 2026-08-05 — S040 EV-032 close (IWXXM corpus / F32 VONA)

### Added
- **F32**: VONA TAC lint → convert → XSD+SCH; FE Examples `vona_a7_1` (`wmoPass`); API
  `product=vona` (PR #848).
- **#835**: TC SIGMET A6-2-TC equality promoted to `wmoPass`.

### Docs
- Release-line adoptability / staff guide (#808/#847); #846 corpus children filed (epic remains open).

### Deploy
- Initial DOKS smoke @ `20260804214648-dfecba4`; re-verified on `20260805115809-d3f4bb9`.
- Report: [evolve-summary.md](sessions/S040-iwxxm-corpus-quality/reports/evolve-summary.md).

## 2026-08-05 — S042 EV-034 (F30 CD deepen — DOKS auto-rollout)

### Added
- **F30 AC7 / TC-F30-007**: `main` Deploy rolls DOKS `metar-api` / `metar-frontend` /
  `metar-worker` to the immutable `TIMESTAMP-SHA` GHCR tag via
  `scripts/deploy/doks_rollout_images.sh` and Actions secret `KUBE_CONFIG`.

### Fixed
- Deploy reject DigitalOcean `doctl` exec-auth kubeconfigs (runners lack `doctl`), PR #868.

### Deploy
- Live proof: CI [31003268652](https://github.com/EMPIRIC2/TAC-to-IWXXM/actions/runs/31003268652);
  tag `20260805115809-d3f4bb9`; `/health` 200.
- Reports: [evolve-summary.md](sessions/S042-doks-cd-rollout/reports/evolve-summary.md),
  [deploy-smoke.md](sessions/S042-doks-cd-rollout/reports/deploy-smoke.md).

## Unreleased — S038 EV-031 (#842 / #830 / #712 platform independence)

### Added
- **F30**: DigitalOcean Postgres product DB (`DATABASE_URL`); DOKS API + static FE + F8
  worker IaC; Alembic under `apps/backend/` (CI/deploy idempotent `upgrade head`).
- **F31**: Hybrid work sessions: guest IndexedDB + persistent loss-of-progress notice;
  optional Supabase Auth → DO Postgres `/api/v1/work-sessions*`; auto-upload on login.
- Provisional DOKS live harness (Host-header / no `/etc/hosts`):
  `make test-live-e2e-doks-provisional`, `test-live-connectivity-doks-provisional`,
  `test-live-topology-doks-provisional`.

### Changed
- Supabase = **Auth only** (JWKS-only verify); no product PostgREST / Supabase DB writers
  on default path ([](adr/-platform-independence-auth-do-doks.md)).
- F21 Amended: public convert retained; Auth restored for long-term storage.
- F8 worker store/quarantine → SQLAlchemy `DATABASE_URL` (amend).

### Deploy
- Provisional cutover under `D-S038-t63-waive` (LB `168.144.12.70` + placeholder Hosts).
- H4–H5 + Playwright F31 + TC-EV031 topology PASS on provisional DOKS (T7.1–T7.3).
- **13-deploy-smoke** re-verify: Host-header 5/5, H0c/H4/H5, topology 3/3, pods Running,
  Render `/health` **503** ([deploy-smoke.md](sessions/S038-platform-independence-842/reports/deploy-smoke.md)).
- **T6.5 / TC-F30-005**: Render API + FE + worker **suspended** (`D-S038-t65-waive`:
  soak waived day 0/7); historical URLs in
  [ops/render-decommission-archive.md](ops/render-decommission-archive.md);
  `config/prod.json` + CI Deploy retargeted to DOKS / GHCR-only (no Render hooks).
- Real public DNS + HTTPS still residual (`D-S038-t63-waive`).
- Reports: [evolve-summary.md](sessions/S038-platform-independence-842/reports/evolve-summary.md),
  [deploy-report.md](sessions/S038-platform-independence-842/reports/deploy-report.md),
  [t6.5-render-decommission.md](sessions/S038-platform-independence-842/reports/t6.5-render-decommission.md).

## 2026-08-03 — S037 EV-030 (#831 / #829 / #820 quality residuals)

### Added
- **F29**: Parameterized lint/convert/validate rule matrices under `tests/quality_matrices/`
  (METAR/SPECI pilot + inventory gate + PR smoke).

### Changed
- #829 TC SIGMET lint deepen; Examples unlock `sigmet-A6-2-TC` as **`wmoReference`**
  (equality residual → [#835](https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/835)).
- #820 VAA/TCA structured `LABEL:` + AHL decode; official peers empty residuals.
- `tac2iwxxm` **0.2.4**.

### Deploy
- PR [#832](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/832) merged (`8bd111c`).
- Live smoke PASS (H0c–H5 + FE A6-2-TC seed). CI deploy hook 500 → Render REST redeploy.
  API `dep-d9ob293l550s73a65rfg` · FE `dep-d9ob2brm8hqs73fu8k2g` (`…:20260803151459-8bd111c`).
  Report: [deploy-smoke.md](sessions/S037-quality-residuals-831/reports/deploy-smoke.md).

## 2026-08-02 — S036 EV-029 (#823 eight-family AHL + F28 SWXA)

### Added
- **F28**: SWXA quality bar: registry lint, `product=swxa` API, convert →
  `iwxxm:SpaceWeatherAdvisory`, XSD+SCH, Examples unlock `spacewx-A7-3` (`wmoReference`).
- Eight-family AHL / `reportStatus` / product-order / report-state matrix smokes
  (TC-EV029-001..008).

### Changed
- Deepen F6 / F12 / F15 / F20 / F23 (incl. TC SIGMET #738) / F24 / F26 / F27 AHL and
  quality packs; `tac2iwxxm` **0.2.3**.

### Deploy
- PR [#828](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/828) merged (`4e6577a`).
- Live smoke PASS (H0c–H5 + SWXA catalog/convert + FE Examples seed).
  API `dep-d9ntlclbedkc73fvcuvg` · FE `dep-d9ntlde1egvs738ph9h0`.
  Report: [deploy-smoke.md](sessions/S036-eight-family-ahl-rules-823/reports/deploy-smoke.md).

## 2026-07-31 — S034 EV-027 (#815 official WMO decode residual matrix)

### Added
- **F25 / F9 / F7.g deepen**: Official WMO TAC peer inventory locked to catalog ∪
  `FIXTURE_GAPS`; parametrized decode residual matrix CI (happy-path → empty or
  allowlisted residuals with standing-doc intent + child issue).

### Changed
- Decode fixes for cheap residuals (RVR / CNL / VA SIGMET geometry); VAA/TCA G4
  allowlisted with child [#820](https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/820).

### Deploy
- PR [#821](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/821) merged (`ad36aa0`);
  #815 closed. 13 / TC-EV027-005 waived (no FE deploy this cycle).

## 2026-07-31 — S033 EV-026 (#809 VA multi-location equality)

### Changed
- **F23 / F6 / F7**: WMO `sigmet-multi-location-VA` encoder matches vendor under annex3
  defaults (`canonicalize_xml` equality): calendar/ATS–MWO stamps, ring order +
  2dp coords, phenomenonTime xlink reuse.
- Examples catalog `sigmet_multi_location_va` promoted **wmoReference → wmoPass** (UJ-041).

### Deploy
- PR [#817](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/817) merged (`101f555`).
- Live smoke COMPLETE (H0c–H5 + catalog passer + VA SIGMET convert).
  API `dep-d9miestbedkc73dr3j9g` · FE `dep-d9mietnqj5pc73d3c8a0`.
  Report: [deploy-smoke.md](sessions/S033-va-multi-location-equality/reports/deploy-smoke.md).

## 2026-07-30 — S027 EV-021 (F26 VAA + F27 TCA quality)

### Added
- **F26**: VAA quality bar: registry lint, WMO `va-advisory-A7-2` golden convert,
  XSD+SCH, workbench Examples unlock (`iwxxm:VolcanicAshAdvisory`).
- **F27**: TCA quality bar: same bar for `tc-advisory-A2-2` /
  `iwxxm:TropicalCycloneAdvisory`.
- Combined `wmo-quality.yml` pack extended for VAA+TCA (S02.L1).

### Changed
- Convert path keeps multi-line VAA/TCA TAC whole (no line-split shredding).
- Examples catalog incremental unlock for VAA/TCA WMO passers (S02.M2).

### Deploy
- PR [#794](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/794) merged (`df56d1f`).
- Live smoke COMPLETE (H0c–H5 + VAA/TCA catalog/lint/convert).
  API `dep-d9lmsdflk1mc739232ug` · FE `dep-d9lmsefqj5pc739d3it0`.
  Report: [deploy-smoke.md](sessions/S027-vaa-quality/reports/deploy-smoke.md).

## 2026-07-28 — S023 EV-017 (F21 public app + F22 privacy)

### Added
- **F21**: Public unauthenticated converter: no operator login/JWT; Auth routes 404.
- **F7.h**: Work history in browser IndexedDB (local Draft/WIP/Finished); no `/api/v1/work-sessions`.
- **F22**: Privacy notice + settings (Solution A) + Global Privacy Control honor; IndexedDB
  disclosure; preferences in localStorage only.
- Abuse controls: public + dissemination rate limits (`slowapi`); request body size cap.

### Changed
- Deleted `packages/auth`; retired `DISABLE_AUTH` / `api.disableAuth` dual path.
- Live E2E / H6: no `E2E_USER_*` login fixture (`TC-F21-auth-gone`).
- Deploy + env-contract rewritten for public API + F8 worker secrets only ([deploy.md](deploy.md),
  [env-contract.md](env-contract.md)); Accepted (supersedes for operator history).

### Deploy
- Cutover PRs [#786](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/786) /
  [#787](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/787) / [#788](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/788).
- Live smoke COMPLETE (H0c–H5 + Playwright F21/F22 5/5). API Auth leftovers removed
  (`SUPABASE_URL` / `SUPABASE_SECRET_KEY`); worker service-role retained. Redeploy
  `dep-d9kii12jobas73fl4bi0`.

## 2026-07-27 — S021 EV-016 (F7.g workbench golden examples)

### Added
- **F7.g**: Pre-loaded golden examples in FileConverter (TAC / AHL / happy-path IWXXM),
  demo labeling, Vitest TC-F7-008 / UJ-032 (T0).

### Changed
- F7 remains **Planned**; F7.g deepen merged via PR
  [#782](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/782) (`c49f22b`); #780 closed.

### Deploy
- CI pushed `ghcr.io/empiric2/tac-to-iwxxm/*:20260727004311-c49f22b`; **live Render not
  updated** (still joseph GHCR paths). Live H4–H5 / UJ-032 **waived** to
  [#781](https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/781)
  (`docs/sessions/S021-golden-examples-ui/reports/deploy-smoke.md`).

## 2026-07-22 — S020 EV-015 (F20 TAF + SPECI quality bar)

### Added
- **F20**: TAF + SPECI quality bar (F15 sequel): registry deepen, accept/negative fixtures,
  Annex-3 / IWXXM-US goldens, FE catalog TAF tag filters, API catalog `product=taf|speci`.

### Changed
- Feature-list F20 → **Done**; deepens F6.b / F6.c / F12.

### Deploy
- PR [#778](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/778) merged `eae8bdc`;
  Render API+FE `…-eae8bdc`; H1–H5 + catalog taf/speci live smoke PASS
  (`docs/sessions/S020-aerodrome-quality/reports/deploy-smoke.md`).

## 2026-07-21 — S019 EV-014 (Dissemination epic F16–F19)

### Added
- **F16–F19**: Operator dissemination drawer (Convert&Send / Upload) with backend-mediated
  `POST /api/v1/dissemination/preflight` + `/send`; multi-DB writer-contract (Postgres, MySQL,
  SQL Server, SQLite); WIS2 + EDIS sinks; AMHS/SWIM/AFS staging stubs (`packages/dissemination`).
- SSRF egress allowlist (`DISSEMINATION_EGRESS_ALLOWLIST`,); Compose wis2box CI harness.
- Playwright UJ-027–030 + `make test-mock-byoc-smoke` close-gate evidence.

### Changed
- Feature-list F16–F19 → **Done**; Q15/Q21 close gate amended to mock/harness BYOC for EV-014
  (`D-S019-EV014-Q15-mock-waive`). Live destination demos deferred (optional follow-up).
- amended (destination secrets memory-only); package/API cut.

### Deploy
- PRs [#771](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/771) /
  [#772](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/772) merged; API + frontend
  drawer live. Smoke: H0c/H1/H4/H5 + mock BYOC
  (`docs/sessions/S019-dissemination-upload/reports/deploy-smoke.md`).
- Live Render allowlist left empty (fail-closed) until operator sets exact BYOC hosts.

## 2026-07-20 — S016 EV-012 (Manual TAC Input modes validation / #730)

### Added
- Playwright **TC-F7-007** (UJ-025): Manual TAC Input modes T1–T6 (TAC / AHL / COLLECT,
  auto-switch, `.gz` COLLECT, read-only finished session).

### Changed
- Workbench: toast on convert-time AHL/COLLECT auto-switch; classify COLLECT after gzip inflate.
- Specs: UJ-025 + TC-F7-007; F7 remains **Planned**; COLLECT stays **501** ().

### Deploy
- PR [#746](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/746) merged (`37be5f8`);
  Render API + frontend-v4-web redeployed 2026-07-20. Smoke: H0ci/H0c/H3/H4/H5 + AHL + COLLECT
  501 + live workbench **PASS** (`docs/sessions/S016-manual-tac-input-modes/reports/deploy-smoke.md`).

## 2026-07-20 — S015 EV-011 (F15 METAR lint registry + #732 quality)

### Added
- **F15**: Maintainable `tac-validate` issue registry (`IssueSpec` / SCREAMING_SNAKE codes +
  `info`|`warning`|`error`); docs/JSON catalog with CI drift gates; R1–R8 METAR/SPECI accept +
  negative fixtures; `GET /api/v1/lint-issue-catalog` + workbench catalog tooltips/panel ().
- Convert goldens: expanded Annex-3 / IWXXM-US METAR/SPECI (AUTO/CAVOK/COR adjacency) + R6/R7 tests.

### Changed
- Deepened **F6** / **F12** METAR/SPECI lint and convert fidelity; coverage-matrix R1–R8 closed.
- No new CORS origins, env knobs, or DB migrations this cycle.

### Deploy
- PR [#742](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/742) merged (`b405a96`);
  Render API + frontend-v4-web redeployed 2026-07-20. Smoke: H0ci/H1/H0c/H3/H4/H5 + F15 catalog
  **PASS** (`docs/sessions/S015-metar-lint-quality/reports/deploy-smoke.md`).
- PyPI `tac-validate-v0.1.1` deferred (follow-up).

## 2026-07-19 — S014 EV-010 (F11 msgspec HTTP + F12–F14 packages)

### Added
- **F11**: msgspec response encode on high-churn convert/validate/lint/decode routes ();
  Rust `iwxxm-validate` SDK path; xsdata `iwxxm_xsd` models ().
- **F12–F14**: Publishable `tac-validate` / `iwxxm-validate` / `tac2iwxxm[+validate]` packaging
  + PyPI OIDC workflow (matrix); **0.1.0** live on PyPI (token bootstrap; OIDC for later tags).

### Changed
- Backend HTTP response path for operator convert/validate; FE OpenAPI/client types aligned.
- **F13**: `iwxxm-validate` Rust caches compiled XSD/Schematron (process-wide) so hot-path
  validate meets E10-35 hard 0.85× vs lxml (T6.6).
- No new CORS origins, env knobs, or DB migrations this cycle.

### Deploy
- PR [#726](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/726) merged (`c73e0ad`);
  Render API + frontend-v4-web redeployed 2026-07-19. Smoke: H0ci/H1/H0c/H3/H4/H5 + H6′ UJ-022
  **PASS** (`docs/sessions/S014-package-publish-validation/reports/deploy-smoke.md`).

## 2026-07-17 — S013 EV-009 (F9 live decode + F10 preview UX)

### Added
- **F9**: Value-aware TAC decode explanations for all seven products + deterministic
  plain-language `summary` on `POST /api/v1/decode-tac`; live "Plain language" block in the
  workbench decode panel (UJ-020).
- **F10**: Side-by-side IWXXM preview pane (`IwxxmPreviewPane`) with Soft-preview / Passed
  badge; `MISSING_TERMINATOR` downgraded to `info` with one-click "Add `=`" quick fix
  (UJ-021;).

### Changed
- Decode/lint contracts additive-only (`summary`, `info` severity + `fixes[]` already present).
- No new endpoints, env vars, CORS origins, or DB migrations.

### Deploy
- PR [#723](https://github.com/EMPIRIC2/TAC-to-IWXXM/pull/723) merged; Render API +
  frontend-v4-web redeployed 2026-07-17. Smoke: H1/H0c/H3/H4/H5 + H6′ UJ-020/021 **PASS**
  (`docs/sessions/S013-live-decode-preview-ux/reports/deploy-smoke.md`).

## Unreleased — S008 EV-006 (F6 cutover + F8 worker)

### Added
- **F6 `tac2iwxxm`**: seven-product annex3 convert (AIRMET, METAR, SIGMET, SPECI, TAF, VAA, TCA)
  plus `iwxxm_us` for METAR/SPECI/TAF (thin SIGMET/AIRMET US namespace).
- **F8 `apps/worker`**: Render Background Worker poller → lint → convert → validate →
  Supabase `iwxxm_ingest_results` `iwxxm_ingest_quarantine` ().
- Live gates: H7 bulletin smoke (`make test-live-bulletin`), H3 convert/lint smoke,
  worker ingest table probe (T7.2–T7.4).

### Changed
- **`/api/v1/convert`** cutover from `packages/gifts` to `tac2iwxxm`; health field
  `tac2iwxxm_available` replaces `gifts_available` (PRs #706–#708; deploy pending on `main`).
- Template: `static+api` → **`static+api+worker`**.

### Removed
- `packages/gifts` (hard cutover).

### Deploy notes
- Apply `supabase/migrations/20260712000009_iwxxm_ingest_store_quarantine.sql` before enabling
  the worker (applied on staging project `ktvxijislbtgqapllmuk`).
- Worker service: `metar-to-iwxxm-worker` (Render Background Worker, docker-from-git).
- Staging API still reports `gifts_available` until cutover image lands on `main-latest`.
