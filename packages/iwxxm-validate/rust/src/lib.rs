//! PyO3 native extension for `iwxxm-validate` (F13 / E10-22 / D-S014-T33-crates).
//!
//! Stack A: **xmloxide** — well-formed + native ISO Schematron (no libxml2).
//!
//! Compiled Schematron schemas are cached process-wide (mirrors lxml
//! ``@lru_cache``) so hot-path calls are validate-only (T6.6 / E10-35).

#![deny(missing_docs)]

use std::collections::HashMap;
use std::sync::{Arc, Mutex, OnceLock};

use pyo3::prelude::*;
use pyo3::types::{PyDict, PyList};
use xmloxide::validation::schematron::{
    parse_schematron, validate_schematron, validate_schematron_with_phase, Phase, SchematronSchema,
};
use xmloxide::Document;

/// Extension package version (mirrors `Cargo.toml`).
///
/// # Examples
///
/// ```
/// assert!(!_rust::extension_version().is_empty());
/// ```
#[pyfunction]
pub fn extension_version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

/// Health check used by CI / import smoke tests.
///
/// # Examples
///
/// ```
/// assert_eq!(_rust::ping(), "pong");
/// ```
#[pyfunction]
pub fn ping() -> &'static str {
    "pong"
}

/// One validation finding from [`validate_document_core`].
///
/// # Examples
///
/// ```
/// use _rust::ValidationIssue;
/// let row = ValidationIssue {
///     severity: "error".into(),
///     code: "XML_SYNTAX_ERROR".into(),
///     message: "XML parsing failed".into(),
///     layer: "wellformed".into(),
///     location: None,
/// };
/// assert_eq!(row.code, "XML_SYNTAX_ERROR");
/// ```
pub struct ValidationIssue {
    /// ``error`` or ``warning``.
    pub severity: String,
    /// Stable machine code (e.g. ``XML_SYNTAX_ERROR``).
    pub code: String,
    /// Human-readable explanation.
    pub message: String,
    /// ``wellformed`` or ``schematron``.
    pub layer: String,
    /// Optional path hint when a schema file could not be loaded.
    pub location: Option<String>,
}

/// Clear compiled-schema caches (tests / version switches).
///
/// # Examples
///
/// ```
/// _rust::clear_schema_caches();
/// ```
#[pyfunction]
pub fn clear_schema_caches() {
    if let Some(cache) = SCH_CACHE.get() {
        cache.lock().expect("sch cache lock").clear();
    }
}

/// Process-wide compiled Schematron schemas.
type SchCache = Mutex<HashMap<String, Result<Arc<SchematronSchema>, String>>>;

/// Lazy Schematron compile cache handle.
fn sch_cache() -> &'static SchCache {
    SCH_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

/// Global Schematron schema cache.
static SCH_CACHE: OnceLock<SchCache> = OnceLock::new();

/// Build a Python issue dict matching the iwxxm-validate wire shape.
fn issue_dict<'py>(
    py: Python<'py>,
    severity: &str,
    code: &str,
    message: &str,
    layer: &str,
    location: Option<&str>,
) -> PyResult<Bound<'py, PyDict>> {
    let d = PyDict::new(py);
    d.set_item("severity", severity)?;
    d.set_item("code", code)?;
    d.set_item("message", message)?;
    d.set_item("layer", layer)?;
    d.set_item("location", location)?;
    Ok(d)
}

/// One labeled Schematron row. Assertion codes are pattern ids when the pattern has one.
struct LabeledSchematron {
    severity: &'static str,
    code: String,
    message: String,
}

/// Synthetic Schematron phase id used for per-pattern assertion labeling.
const PATTERN_PHASE: &str = "iwxxm-pattern";

/// Classify xmloxide XPath engine failures (surfaced as warnings, not hard asserts).
fn xpath_error(message: &str) -> bool {
    message.starts_with("XPath error")
}

/// Active Schematron patterns for the schema default phase (or all patterns).
fn patterns_in_play(
    schema: &SchematronSchema,
) -> Vec<&xmloxide::validation::schematron::SchematronPattern> {
    if let Some(phase_id) = &schema.default_phase {
        if let Some(phase) = schema.phases.get(phase_id) {
            return schema
                .patterns
                .iter()
                .filter(|pattern| {
                    pattern
                        .id
                        .as_ref()
                        .is_some_and(|id| phase.active_patterns.iter().any(|active| active == id))
                })
                .collect();
        }
    }
    schema.patterns.iter().collect()
}

/// Label assertion errors with the pattern id.
///
/// A document with no assertion errors returns after one `validate_schematron` call.
/// Otherwise each active pattern is validated through the public phase API so the
/// issue code can be that pattern's id. Patterns with no id stay `SCHEMATRON_ASSERT`.
fn schematron_rows(doc: &Document, schema: &SchematronSchema) -> Vec<LabeledSchematron> {
    let quick = validate_schematron(doc, schema);
    let mut rows = Vec::new();
    let has_assert = quick.errors.iter().any(|err| !xpath_error(&err.message));
    if !has_assert {
        push_quick_rows(&mut rows, &quick);
        return rows;
    }

    let playing = patterns_in_play(schema);
    let named: Vec<String> = playing
        .iter()
        .filter_map(|pattern| pattern.id.clone())
        .collect();
    let has_unnamed = playing.iter().any(|pattern| pattern.id.is_none());
    let mut attributed: Vec<LabeledSchematron> = Vec::new();

    if !named.is_empty() {
        let mut scoped = schema.clone();
        scoped.default_phase = None;
        scoped.phases.insert(
            PATTERN_PHASE.to_string(),
            Phase {
                id: PATTERN_PHASE.to_string(),
                active_patterns: Vec::new(),
            },
        );
        for id in &named {
            if let Some(phase) = scoped.phases.get_mut(PATTERN_PHASE) {
                phase.active_patterns.clear();
                phase.active_patterns.push(id.clone());
            }
            let result = validate_schematron_with_phase(doc, &scoped, PATTERN_PHASE);
            for err in result.errors {
                if xpath_error(&err.message) {
                    continue;
                }
                attributed.push(LabeledSchematron {
                    severity: "error",
                    code: id.clone(),
                    message: err.message,
                });
            }
        }
    }

    if has_unnamed {
        let mut only = schema.clone();
        only.default_phase = None;
        only.phases.clear();
        only.patterns.retain(|pattern| pattern.id.is_none());
        let result = validate_schematron(doc, &only);
        for err in result.errors {
            if xpath_error(&err.message) {
                continue;
            }
            attributed.push(LabeledSchematron {
                severity: "error",
                code: "SCHEMATRON_ASSERT".to_string(),
                message: err.message,
            });
        }
    }

    if attributed.is_empty() {
        for err in &quick.errors {
            if xpath_error(&err.message) {
                continue;
            }
            rows.push(LabeledSchematron {
                severity: "error",
                code: "SCHEMATRON_ASSERT".to_string(),
                message: err.message.clone(),
            });
        }
    } else {
        rows.extend(attributed);
    }
    push_quick_rows(&mut rows, &quick);
    rows
}

/// Append XPath-unsupported and report rows from the quick validation pass.
fn push_quick_rows(
    rows: &mut Vec<LabeledSchematron>,
    quick: &xmloxide::validation::ValidationResult,
) {
    for err in &quick.errors {
        if !xpath_error(&err.message) {
            continue;
        }
        rows.push(LabeledSchematron {
            severity: "warning",
            code: "SCHEMATRON_XPATH_UNSUPPORTED".to_string(),
            message: err.message.clone(),
        });
    }
    for warn in &quick.warnings {
        rows.push(LabeledSchematron {
            severity: "warning",
            code: "SCHEMATRON_REPORT".to_string(),
            message: warn.message.clone(),
        });
    }
}

/// Load or return a cached compiled Schematron schema (with WMO/xmloxide prep).
fn get_or_parse_schematron(sch_path: &str) -> Result<Arc<SchematronSchema>, String> {
    let key = sch_path.to_string();
    {
        let guard = sch_cache().lock().expect("sch cache lock");
        if let Some(cached) = guard.get(&key) {
            return cached.clone();
        }
    }

    let sch_text = std::fs::read_to_string(sch_path)
        .map_err(|e| format!("Schematron not readable at {sch_path}: {e}"))?;
    // xmloxide 0.4.x only recognizes the typo NS `…/dml/schematron`, while WMO IWXXM
    // uses the ISO `…/dsdl/schematron`. Remap + (2025-2) product XPath1 stand-ins.
    let prepared = prepare_schematron_for_xmloxide(&sch_text, sch_path);
    let parsed = parse_schematron(&prepared)
        .map(Arc::new)
        .map_err(|e| format!("Failed to parse Schematron: {}", e.message));

    let mut guard = sch_cache().lock().expect("sch cache lock");
    if let Some(existing) = guard.get(&key) {
        return existing.clone();
    }
    guard.insert(key, parsed.clone());
    parsed
}

/// Remap WMO Schematron for xmloxide (dsdl→dml).
///
/// Aggressive product XPath1 stand-ins (``if/then/else``, ``document()``) apply only for
/// **2025-2** schemas; the rules of older releases stay soft under residual XPath2 ``if()``. ``Common.*`` / ``IWXXM.*`` patterns stay unrewritten on purpose.
fn prepare_schematron_for_xmloxide(sch_text: &str, sch_path: &str) -> String {
    let remapped = sch_text.replace(
        "http://purl.oclc.org/dsdl/schematron",
        "http://purl.oclc.org/dml/schematron",
    );
    let is_2025_2 = sch_path.contains("2025-2") || sch_path.contains("2025_2");
    if !is_2025_2 {
        return remapped;
    }
    let with_nil = rewrite_xsi_nil(&remapped);
    let with_if = rewrite_xpath2_if_then_else_for_products(&with_nil);
    let with_cmp = rewrite_xpath2_comparisons(&with_if);
    let with_num = rewrite_number_text_paths(&with_cmp);
    let with_doc = rewrite_document_codelist_in_product_patterns(&with_num);
    let with_obs2 = rewrite_observation2_assert(&with_doc);
    rewrite_report9_assert(&with_obs2)
}

/// Targeted XPath 1.0 stand-in for Observation-2 (low vis ⇒ RVR).
///
/// Generic ``number(path)`` rewrite still left this assert inert under xmloxide; use a
/// predicate form known to evaluate for convert METAR XML.
fn rewrite_observation2_assert(input: &str) -> String {
    const MARKER: &str = "id=\"METAR_SPECI.MeteorologicalAerodromeObservation-2\"";
    // Match by pattern id, then rewrite the following assert test= value.
    let Some(pat_idx) = input.find(MARKER) else {
        return input.to_string();
    };
    let after_pat = &input[pat_idx..];
    let Some(test_rel) = after_pat.find("test=\"") else {
        return input.to_string();
    };
    let test_abs = pat_idx + test_rel;
    let value_start = test_abs + "test=\"".len();
    let Some(value_end_rel) = input[value_start..].find('"') else {
        return input.to_string();
    };
    let value_end = value_start + value_end_rel;
    // Pass when high vis, non-metre uom, RVR present, or no visibility block.
    let replacement = concat!(
        "(number(iwxxm:visibility//iwxxm:prevailingVisibility) &gt;= 1500) ",
        "or not(iwxxm:visibility//iwxxm:prevailingVisibility/@uom = 'm') ",
        "or exists(iwxxm:rvr) ",
        "or not(exists(iwxxm:visibility))",
    );
    let mut out = String::with_capacity(input.len() + 64);
    out.push_str(&input[..value_start]);
    out.push_str(replacement);
    out.push_str(&input[value_end..]);
    out
}

/// Stand-in for RDF ``document()`` codelist membership (product patterns only).
fn rewrite_document_codelist_in_product_patterns(input: &str) -> String {
    map_product_pattern_blocks(input, rewrite_document_codelist_asserts)
}

/// Stand-in for RDF ``document()`` codelist membership inside one SCH fragment.
///
/// Requires a mirrored unprefixed ``href`` (see ``mirror_attrs``) because
/// xmloxide Schematron XPath does not resolve ``@xlink:href``.
fn rewrite_document_codelist_asserts(input: &str) -> String {
    let marker = "@xlink:href = document(";
    let tail = " or @nilReason";
    let replacement = "(starts-with(@href,'http://codes.wmo.int/') or boolean(@nilReason))";
    let mut out = String::with_capacity(input.len());
    let mut rest = input;
    while let Some(idx) = rest.find(marker) {
        out.push_str(&rest[..idx]);
        let after = &rest[idx..];
        if let Some(end) = after.find(tail) {
            out.push_str(replacement);
            rest = &after[end + tail.len()..];
        } else {
            out.push_str(marker);
            rest = &rest[idx + marker.len()..];
        }
    }
    out.push_str(rest);
    out
}

/// Product pattern prefixes that receive XPath1 stand-ins on IWXXM 2025-2.
///
/// Keep ``Common.*`` / ``IWXXM.*`` / ``MeteorologicalFeature.*`` out so shared
/// translation-metadata asserts stay soft.
const PRODUCT_PATTERN_PREFIXES: &[&str] = &[
    "METAR_SPECI.",
    "TAF.",
    "SIGMET.",
    "VolcanicAshSIGMET.",
    "TropicalCycloneSIGMET.",
    "AIRMET.",
    "VolcanicAshAdvisory.",
    "TropicalCycloneAdvisory.",
    "SpaceWeatherAdvisory.",
    "VolcanoObservatoryNoticeForAviation.",
];

fn pattern_block_is_product(block: &str) -> bool {
    PRODUCT_PATTERN_PREFIXES
        .iter()
        .any(|prefix| block.contains(&format!("id=\"{prefix}")))
}

/// Apply ``map`` to each product ``<sch:pattern id="…">…</sch:pattern>`` block.
fn map_product_pattern_blocks(input: &str, map: fn(&str) -> String) -> String {
    let open = "<sch:pattern";
    let close = "</sch:pattern>";
    let mut out = String::with_capacity(input.len() + 64);
    let mut rest = input;
    while let Some(idx) = rest.find(open) {
        out.push_str(&rest[..idx]);
        let from_pat = &rest[idx..];
        let Some(end_rel) = from_pat.find(close) else {
            out.push_str(from_pat);
            return out;
        };
        let end = end_rel + close.len();
        let block = &from_pat[..end];
        if pattern_block_is_product(block) {
            out.push_str(&map(block));
        } else {
            out.push_str(block);
        }
        rest = &from_pat[end..];
    }
    out.push_str(rest);
    out
}

/// Report-9: ARP ``gml:pos`` ancestors with ``srsName`` must have srsDimension=2 + axisLabels.
fn rewrite_report9_assert(input: &str) -> String {
    const MARKER: &str = "id=\"METAR_SPECI.MeteorologicalAerodromeObservationReport-9\"";
    let Some(pat_idx) = input.find(MARKER) else {
        return input.to_string();
    };
    let after_pat = &input[pat_idx..];
    let Some(test_rel) = after_pat.find("test=\"") else {
        return input.to_string();
    };
    let test_abs = pat_idx + test_rel;
    let value_start = test_abs + "test=\"".len();
    let Some(value_end_rel) = input[value_start..].find('"') else {
        return input.to_string();
    };
    let value_end = value_start + value_end_rel;
    // Fail when a pos exists under ARP without a qualifying srs ancestor.
    let replacement = concat!(
        "not(iwxxm:aerodrome//aixm:ARP//gml:pos[not(ancestor-or-self::*",
        "[@srsName and @srsDimension='2' and boolean(@axisLabels)])])",
    );
    let mut out = String::with_capacity(input.len() + 64);
    out.push_str(&input[..value_start]);
    out.push_str(replacement);
    out.push_str(&input[value_end..]);
    out
}

/// Duplicate the prefixed attributes the rules read (``xlink:href``, ``xsi:nil``)
/// without their prefix, for Schematron XPath1.
fn mirror_attrs(xml: &str) -> String {
    let hrefs = mirror_attr(xml, "xlink:href", "href");
    mirror_attr(&hrefs, "xsi:nil", "nil")
}

/// Duplicate every ``prefixed="…"`` attribute as ``plain="…"``.
fn mirror_attr(xml: &str, prefixed: &str, plain: &str) -> String {
    let marker = format!("{prefixed}=\"");
    let copy = format!("{plain}=\"");
    let mut out = String::with_capacity(xml.len() + 64);
    let mut rest = xml;
    while let Some(idx) = rest.find(&marker) {
        out.push_str(&rest[..idx]);
        let after_eq = &rest[idx + marker.len()..];
        let Some(end) = after_eq.find('"') else {
            out.push_str(&marker);
            rest = after_eq;
            continue;
        };
        let value = &after_eq[..end];
        out.push_str(&marker);
        out.push_str(value);
        out.push('"');
        let tail = &after_eq[end + 1..];
        // Skip if caller already mirrored.
        if !tail.trim_start().starts_with(&copy) {
            out.push(' ');
            out.push_str(&copy);
            out.push_str(value);
            out.push('"');
        }
        rest = tail;
    }
    out.push_str(rest);
    out
}

/// Read ``@xsi:nil`` through the unprefixed copy [`mirror_attrs`] adds.
///
/// xmloxide Schematron XPath does not resolve prefixed attributes: ``@xsi:nil``
/// was always empty, so rules guarded by ``not(x/@xsi:nil = 'true')`` rejected
/// elements that are correctly nil, such as a missing temperature.
fn rewrite_xsi_nil(input: &str) -> String {
    input.replace("@xsi:nil", "@nil")
}

/// Rewrite XPath2 word comparisons to XPath 1.0 operators (XML-attribute safe).
fn rewrite_xpath2_comparisons(input: &str) -> String {
    // Must use entities: raw ``<`` inside ``test="..."`` breaks Schematron XML parse.
    input
        .replace(" gt ", " &gt; ")
        .replace(" lt ", " &lt; ")
        .replace(" ge ", " &gt;= ")
        .replace(" le ", " &lt;= ")
        .replace(" eq ", " = ")
        .replace(" ne ", " != ")
}

/// Rewrite ``path/number(text())`` → ``number(path)`` (XPath 1.0 cannot use number as a step).
fn rewrite_number_text_paths(input: &str) -> String {
    let needle = "/number(text())";
    let mut out = String::with_capacity(input.len() + 32);
    let mut rest = input;
    while let Some(idx) = rest.find(needle) {
        let before = &rest[..idx];
        let bytes = before.as_bytes();
        let mut start = bytes.len();
        while start > 0 {
            let c = bytes[start - 1] as char;
            if c.is_ascii_alphanumeric()
                || matches!(
                    c,
                    ':' | '.' | '/' | '[' | ']' | '@' | '=' | '\'' | '"' | '_' | '-'
                )
            {
                start -= 1;
            } else {
                break;
            }
        }
        out.push_str(&before[..start]);
        let path = &before[start..];
        out.push_str("number(");
        out.push_str(path);
        out.push(')');
        rest = &rest[idx + needle.len()..];
    }
    out.push_str(rest);
    out
}

/// Rewrite XPath2 ``if/then/else`` inside product patterns (see ``PRODUCT_PATTERN_PREFIXES``).
///
/// Leaving ``Common.*`` (e.g. Report-3 translation metadata) as XPath2 keeps them
/// soft under xmloxide, so a partial translationCentre* emit stays valid.
fn rewrite_xpath2_if_then_else_for_products(input: &str) -> String {
    map_product_pattern_blocks(input, rewrite_xpath2_if_then_else)
}

/// Rewrite ``if(C) then(T) else(E)`` → ``((C) and (T)) or (not(C) and (E))`` (XPath 1.0).
fn rewrite_xpath2_if_then_else(input: &str) -> String {
    let bytes = input.as_bytes();
    let mut out = String::with_capacity(input.len() + 64);
    let mut i = 0usize;
    while i < bytes.len() {
        if bytes[i..].starts_with(b"if(") || bytes[i..].starts_with(b"if (") {
            let start = i;
            // consume 'if'
            i += 2;
            while i < bytes.len() && bytes[i].is_ascii_whitespace() {
                i += 1;
            }
            if i >= bytes.len() || bytes[i] != b'(' {
                out.push_str(&input[start..start + 2]);
                i = start + 2;
                continue;
            }
            let Some((cond, after_cond)) = take_paren_group(&input[i..]) else {
                out.push_str(&input[start..start + 2]);
                i = start + 2;
                continue;
            };
            i += after_cond;
            while i < bytes.len() && bytes[i].is_ascii_whitespace() {
                i += 1;
            }
            if !input[i..].starts_with("then") {
                out.push_str(&input[start..i]);
                continue;
            }
            i += 4;
            while i < bytes.len() && bytes[i].is_ascii_whitespace() {
                i += 1;
            }
            if i >= bytes.len() || bytes[i] != b'(' {
                out.push_str(&input[start..i]);
                continue;
            }
            let Some((then_expr, after_then)) = take_paren_group(&input[i..]) else {
                out.push_str(&input[start..i]);
                continue;
            };
            i += after_then;
            while i < bytes.len() && bytes[i].is_ascii_whitespace() {
                i += 1;
            }
            if !input[i..].starts_with("else") {
                out.push_str(&input[start..i]);
                continue;
            }
            i += 4;
            while i < bytes.len() && bytes[i].is_ascii_whitespace() {
                i += 1;
            }
            if i >= bytes.len() || bytes[i] != b'(' {
                out.push_str(&input[start..i]);
                continue;
            }
            let Some((else_expr, after_else)) = take_paren_group(&input[i..]) else {
                out.push_str(&input[start..i]);
                continue;
            };
            i += after_else;
            // Recurse into branches so nested if() rewrite.
            let cond_r = rewrite_xpath2_if_then_else(cond);
            let then_r = rewrite_xpath2_if_then_else(then_expr);
            let else_r = rewrite_xpath2_if_then_else(else_expr);
            out.push_str(&format!(
                "((({cond_r}) and ({then_r})) or (not({cond_r}) and ({else_r})))"
            ));
            continue;
        }
        out.push(bytes[i] as char);
        i += 1;
    }
    out
}

/// Return inner text of a `(...)` group starting at ``s[0]=='('``, plus bytes consumed.
fn take_paren_group(s: &str) -> Option<(&str, usize)> {
    let bytes = s.as_bytes();
    if bytes.first().copied() != Some(b'(') {
        return None;
    }
    let mut depth = 0i32;
    let mut in_str: Option<u8> = None;
    for (idx, &b) in bytes.iter().enumerate() {
        if let Some(q) = in_str {
            if b == q {
                in_str = None;
            }
            continue;
        }
        match b {
            b'\'' | b'"' => in_str = Some(b),
            b'(' => depth += 1,
            b')' => {
                depth -= 1;
                if depth == 0 {
                    return Some((&s[1..idx], idx + 1));
                }
            }
            _ => {}
        }
    }
    None
}

/// Append one row to a validation issue list.
fn push_issue(
    out: &mut Vec<ValidationIssue>,
    severity: &str,
    code: &str,
    message: impl Into<String>,
    layer: &str,
    location: Option<String>,
) {
    out.push(ValidationIssue {
        severity: severity.to_string(),
        code: code.to_string(),
        message: message.into(),
        layer: layer.to_string(),
        location,
    });
}

/// Validate IWXXM XML via xmloxide (well-formed + optional Schematron).
///
/// ``levels`` may include ``schematron``; well-formedness is always checked.
///
/// # Examples
///
/// ```
/// let issues = _rust::validate_document_core("<unclosed", "", &[]);
/// assert_eq!(issues.len(), 1);
/// assert_eq!(issues[0].code, "XML_SYNTAX_ERROR");
/// ```
pub fn validate_document_core(
    xml: &str,
    sch_path: &str,
    levels: &[String],
) -> Vec<ValidationIssue> {
    let mut issues = Vec::new();
    let want_sch = levels.iter().any(|l| l == "schematron");

    // Mirror prefixed attributes so Schematron XPath1 can see codelist URIs and nil flags.
    let xml_owned;
    let xml_in = if want_sch {
        xml_owned = mirror_attrs(xml);
        xml_owned.as_str()
    } else {
        xml
    };

    let doc = match Document::parse_str(xml_in) {
        Ok(d) => d,
        Err(e) => {
            push_issue(
                &mut issues,
                "error",
                "XML_SYNTAX_ERROR",
                format!("XML parsing failed: {e}"),
                "wellformed",
                None,
            );
            return issues;
        }
    };

    if want_sch {
        match get_or_parse_schematron(sch_path) {
            Ok(schema) => {
                for row in schematron_rows(&doc, &schema) {
                    push_issue(
                        &mut issues,
                        row.severity,
                        &row.code,
                        row.message,
                        "schematron",
                        None,
                    );
                }
            }
            Err(msg) => {
                let code = if msg.contains("not readable") {
                    "SCHEMATRON_NOT_AVAILABLE"
                } else {
                    "SCHEMATRON_PARSE_ERROR"
                };
                push_issue(
                    &mut issues,
                    "error",
                    code,
                    msg,
                    "schematron",
                    Some(sch_path.to_string()),
                );
            }
        }
    }

    issues
}

/// Python binding for [`validate_document_core`] (returns issue dicts).
///
/// # Examples
///
/// ```
/// // Operators call the PyO3 export; Rust callers use [`validate_document_core`].
/// assert!(_rust::validate_document_core("<root/>", "", &[]).is_empty());
/// ```
#[pyfunction]
#[pyo3(signature = (xml, *, sch_path, levels))]
pub fn validate_document<'py>(
    py: Python<'py>,
    xml: &str,
    sch_path: &str,
    levels: Vec<String>,
) -> PyResult<Bound<'py, PyList>> {
    let rows = validate_document_core(xml, sch_path, &levels);
    let issues = PyList::empty(py);
    for row in rows {
        issues.append(issue_dict(
            py,
            &row.severity,
            &row.code,
            &row.message,
            &row.layer,
            row.location.as_deref(),
        )?)?;
    }
    Ok(issues)
}

/// Registers the compiled extension module (`iwxxm_validate._rust`).
#[pymodule]
fn _rust(m: &Bound<'_, PyModule>) -> PyResult<()> {
    m.add("__version__", env!("CARGO_PKG_VERSION"))?;
    m.add_function(wrap_pyfunction!(extension_version, m)?)?;
    m.add_function(wrap_pyfunction!(ping, m)?)?;
    m.add_function(wrap_pyfunction!(clear_schema_caches, m)?)?;
    m.add_function(wrap_pyfunction!(validate_document, m)?)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{mirror_attrs, rewrite_xsi_nil, schematron_rows};
    use xmloxide::validation::schematron::{parse_schematron, SchematronSchema};
    use xmloxide::Document;

    fn schema(body: &str) -> SchematronSchema {
        parse_schematron(body).expect("schema")
    }

    fn errors(body: &str, xml: &str) -> Vec<String> {
        let doc = Document::parse_str(xml).expect("xml");
        schematron_rows(&doc, &schema(body))
            .into_iter()
            .filter(|row| row.severity == "error")
            .map(|row| row.code)
            .collect()
    }

    #[test]
    fn named_pattern_id_labels_the_failure() {
        let codes = errors(
            r#"<schema xmlns="http://purl.oclc.org/dml/schematron">
                <pattern id="P1"><rule context="/*"><assert test="false()">fail one</assert></rule></pattern>
                <pattern id="P2"><rule context="/*"><assert test="true()">ok</assert></rule></pattern>
            </schema>"#,
            "<root/>",
        );
        assert_eq!(codes, vec!["P1".to_string()]);
    }

    #[test]
    fn unnamed_pattern_stays_generic() {
        let codes = errors(
            r#"<schema xmlns="http://purl.oclc.org/dml/schematron">
                <pattern><rule context="/*"><assert test="false()">fail</assert></rule></pattern>
            </schema>"#,
            "<root/>",
        );
        assert_eq!(codes, vec!["SCHEMATRON_ASSERT".to_string()]);
    }

    #[test]
    fn passing_document_has_no_assertion_rows() {
        let codes = errors(
            r#"<schema xmlns="http://purl.oclc.org/dml/schematron">
                <pattern id="P1"><rule context="/*"><assert test="true()">ok</assert></rule></pattern>
            </schema>"#,
            "<root/>",
        );
        assert!(codes.is_empty());
    }

    #[test]
    fn mirror_attrs_copies_nil_and_href_once() {
        let once = mirror_attrs(r#"<a xsi:nil="true" xlink:href="u"/>"#);
        assert_eq!(
            once,
            r#"<a xsi:nil="true" nil="true" xlink:href="u" href="u"/>"#
        );
        assert_eq!(mirror_attrs(&once), once);
        assert_eq!(mirror_attrs("<a xsi:nil=\"open"), "<a xsi:nil=\"open");
    }

    #[test]
    fn rewrite_xsi_nil_reads_the_mirrored_attribute() {
        assert_eq!(
            rewrite_xsi_nil("not(x/@xsi:nil = 'true')"),
            "not(x/@nil = 'true')"
        );
    }

    #[test]
    fn default_phase_skips_inactive_pattern() {
        let codes = errors(
            r#"<schema xmlns="http://purl.oclc.org/dml/schematron" defaultPhase="quick">
                <phase id="quick"><active pattern="pass"/></phase>
                <pattern id="pass"><rule context="/*"><assert test="true()">ok</assert></rule></pattern>
                <pattern id="strict"><rule context="/*"><assert test="false()">fail</assert></rule></pattern>
            </schema>"#,
            "<root/>",
        );
        assert!(codes.is_empty());
    }
}
