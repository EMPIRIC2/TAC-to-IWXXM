# iwxxm-validate

Validate IWXXM XML: well-formedness, XSD, and Schematron. MIT licensed.

Pinned schema snapshots ship inside the wheel (XSD, Schematron, RDF codelists, and
related runtime assets). In the monorepo, official WMO pins are fetched at
build/runtime from `config/schemas/iwxxm-official-pins.json` (vendored trees are
materialization only). This package does **not** parse TAC text.

## Install

```bash
pip install iwxxm-validate
```

Requires Python ≥ 3.12. XSD runs on lxml. Schematron runs on SaxonC-HE
(`saxonche`, installed with the package), which evaluates every official rule.
An optional Rust extension (see below) is the Schematron fallback when
`saxonche` is not installed.

## Start here

| I want to…                                                            | Import                                                             |
| --------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Validate IWXXM XML (XSD + Schematron)                                 | `from iwxxm_validate import validate`                              |
| Validate with Saxon Schematron, Rust as the fallback                  | `from iwxxm_validate import validate_iwxxm, rust_available`        |
| Compare two IWXXM documents for Quality Metrics and ignore formatting | `from iwxxm_validate import to_canonical_xml, canonical_xml_equal` |
| Run validation tuned for Quality Metrics                              | `from iwxxm_validate import validate_for_quality_metrics`          |

Canonical XML means W3C Canonical XML 1.0 (also called C14N). The short names
`c14n_xml` and `c14n_equal` remain as aliases for one package CalVer window.

## Library

```python
from iwxxm_validate import validate, validate_iwxxm

# Pure-Python path (lxml)
report = validate(xml, iwxxm_version="2023-1", profile="annex3")

# Prefer native Rust when available; otherwise falls back to lxml
report = validate_iwxxm(xml, iwxxm_version="2023-1", profile="annex3")
if not report.ok:
    for issue in report.issues:
        print(issue.code, issue.message)
```

```python
from iwxxm_validate import canonical_xml_equal, to_canonical_xml

same = canonical_xml_equal(official_xml, converted_xml)
form = to_canonical_xml(converted_xml)
```

Official pins include `3.0`, `2021-2`, `2023-1`, and `2025-2` (legacy `3.0.0` aliases
`3.0`). Profile `annex3` is the default ICAO Annex 3 path; IWXXM-US is available when
that schema set is present in the wheel.

## CLI

```bash
iwxxm-validate path/to/report.xml --version 2023-1 --profile annex3
iwxxm-validate path/to/report.xml --json
```

Exit `0` when `report.ok`; `1` on validation or I/O errors.

## Output policy overlays

Optional IWXXM output policy YAML via `IWXXM_VALIDATE_POLICY_DIR` . Vendor
XSD/Schematron remain the source of truth; policies select/ignore assert ids. See the
monorepo [Overlay cookbook](https://github.com/EMPIRIC2/TAC-to-IWXXM/blob/stage/docs/domain/overlays/overlay-cookbook.md),
`examples/overlays/`, and copy-paste `examples/starters/`.

```bash
export IWXXM_VALIDATE_POLICY_DIR=packages/iwxxm-validate/examples/starters
iwxxm-validate --check-overlay "$IWXXM_VALIDATE_POLICY_DIR"
```

## Optional native extension

Default `pip install` is pure Python. Building the PyO3 extension (requires `rustc` and
`maturin`) enables faster well-formed + XSD + Schematron evaluation:

```bash
# from a git checkout of the monorepo:
make build-iwxxm-validate-native
```

```python
from iwxxm_validate import rust_available, validate_iwxxm

assert rust_available()
report = validate_iwxxm(xml, iwxxm_version="2023-1", levels=("schematron",))
```

On the pure-Python path, some Schematron dialects may be reported as skipped; the native
path evaluates Schematron in-process and does not emit that skip.

When adding or changing METAR/SPECI Schematron-facing coverage in this monorepo, also
update the F29 quality matrices. See
[`tests/quality_matrices/AUTHORING.md`](../../tests/quality_matrices/AUTHORING.md)
(TC-F29-007).

## Links

- Source: [EMPIRIC2/TAC-to-IWXXM](https://github.com/EMPIRIC2/TAC-to-IWXXM)
- Related packages: [`tac-validate`](https://pypi.org/project/tac-validate/),
  [`tac2iwxxm`](https://pypi.org/project/tac2iwxxm/)
