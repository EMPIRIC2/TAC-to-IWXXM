# Caribbean tester packet → regression map

Machine-readable twin: `fixtures/PACKET_ITEM_MAP.json`.

Every questionnaire row, N-series item, Downloads file, and screenshot maps to at least one test node (or an explicit DEFERRED status).

Inventory **DOCX** rows must be harvest-linked in `caribbean_tester_*.jsonl` **or** listed in `fixtures/docx_sourcing_allowlist.json` (`questionnaire_only`) with matching `docx_sourcing=questionnaire_only` notes on their FILE-* map rows (`test_docx_sourcing.py`, TC-CARIB-011).

## Completeness

See JSON `pct_with_tests` (**97.9%** with tests; 5 deferred walkthrough/auth/empty-popup items). Non-deferred items without tests: **0**.

## Interop policies (single product truth)

| Topic | Policy | Test |
|-------|--------|------|
| Soft preview vs publish | Soft preview never equals Valid; a report with an error issue has `ok: false` | `test_interop_policies.py`, FE `resultCard` |
| Issue code meaning | Every code an answer can hold is in the rule code list with its meaning (`OUTPUT_VALIDATION_WARNING` is replaced by the code of each failed check) | `apps/backend/tests/unit/test_fr105_json_api.py` (TC-API-003) |
| RMK annex3 vs iwxxm_us | annex3 emits `REMARKS_EXCLUDED`; iwxxm_us may retain | `test_annex3_excludes_rmk_while_iwxxm_us_may_retain` |
| GTS / AHL | Library peels AHL for METAR/SPECI/TAF; TT must match product (SA ok for SPECI; METAR body under SPECI → empty_bulletin) | cross-product GTS tests + heading_paste |
| SIGMET CNL vs DECR | CNL → `isCancelReport`; DECR → `WEAKEN` | `test_sigmet_cnl_and_decr_coexist_as_distinct_behaviors` |
| VRB units | Keep `[kn_i]` | cross-product VRB tests |

## UX categories

| Category | Status |
|----------|--------|
| Soft-preview honesty | Addressed (FE + interop) |
| Publish / download gate | Addressed (`ok: false`) |
| Validate-on-TAC message | Addressed (wellformed TAC detect) |
| New TAC mode reset / top bar | Addressed in Convert page (`convert/ConvertPage.test.tsx`) |
| Operator instructions | Expounded Convert Help + public `/help` one-pager (Convert vs Validate, soft preview, paste tips, bulletin date, pitfalls) |
| Busy UI / results stacking | **In progress** — EV-calmer-convert-tutorial-caribbean (Calmer Convert) |
| Empty validation pop-up | Deferred — no stable repro |
| Walkthrough product | **In progress** — UJ-088 empty-state + Help checklist (not offline PPTX) |
| Internal EV-/ADR ids in UI | Guarded (EV-048); screenshots of older builds showed ids — current FE guards |

## Image review

All **65** PNG/JPEG under Downloads were opened with the vision Read tool (15 Jamaica + 50 Guyana). Summary: `fixtures/IMAGE_REVIEW.md`.

[Corpus: product §F6] [Corpus: product §F7] [Corpus: product §F10] [Corpus: tests]
