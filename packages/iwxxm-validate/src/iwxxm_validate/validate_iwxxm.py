"""F13 SDK entrypoint ``validate_iwxxm`` - Saxon Schematron, Rust then lxml fallback (E10-22 / E10-36)."""

from __future__ import annotations

from collections.abc import Sequence
from typing import Any, cast

from iwxxm_validate.ca_eccc_bundle import CA_ECCC_IWXXM_VERSION
from iwxxm_validate.ca_eccc_validate import validate_ca_eccc_layered
from iwxxm_validate.codelists import validate_codelist_references
from iwxxm_validate.declared_package import apply_declared_package
from iwxxm_validate.gml import validate_gml_references
from iwxxm_validate.models import Issue, ValidationReport, issues_from_rust
from iwxxm_validate.native import rust_available, rust_module
from iwxxm_validate.paths import (
    ca_xsd_path,
    codelists_dir,
    schematron_path,
    us_catalog_path,
)
from iwxxm_validate.pin_sch import PinSchError, assert_pin_schematron_match
from iwxxm_validate.schematron import validate_schematron
from iwxxm_validate.schematron_saxon import saxon_available, validate_schematron_saxon
from iwxxm_validate.validate_levels import catalog_roots, report_from_issues
from iwxxm_validate.wellformed import run_wellformed_lxml
from iwxxm_validate.xsd import validate_xsd

# Compat alias for tests that call private helpers on this module.
_catalog_roots = catalog_roots
_report_from_issues = report_from_issues


def _append_extended_levels(
    issues: list[Issue],
    xml_content: str,
    *,
    iwxxm_version: str,
    selected: tuple[str, ...],
) -> list[Issue]:
    """
    Append GML / codelist findings when those levels are selected.

    Uses this module's ``codelists_dir`` so tests can monkeypatch it.

    Parameters
    ----------
    issues : list[Issue]
        Existing findings.
    xml_content : str
        IWXXM XML.
    iwxxm_version : str
        IWXXM release line.
    selected : tuple[str, ...]
        Selected validation levels.

    Returns
    -------
    list[Issue]
        Merged findings.
    """
    out = list(issues)
    try:
        cl_dir = codelists_dir(iwxxm_version)
    except FileNotFoundError:
        cl_dir = None
    if "gml" in selected:
        out.extend(validate_gml_references(xml_content, codelists_dir=cl_dir))
    if "codelists" in selected:
        if cl_dir is not None:
            out.extend(validate_codelist_references(xml_content, codelists_dir=cl_dir))
        else:
            out.append(
                Issue(
                    severity="warning",
                    code="CODELIST_DIR_NOT_FOUND",
                    message=f"Codelists directory not found for {iwxxm_version}",
                    layer="codelists",
                )
            )
    return out


_DEFAULT_LEVELS: tuple[str, ...] = ("xsd", "schematron")
_VALID_PROFILES = frozenset({"annex3", "iwxxm_us", "ca_eccc", "ca_msc_sigmet", "us_nws_convective_sigmet"})
_ENGINE_PROFILE = {
    "ca_msc_sigmet": "ca_eccc",
    "us_nws_convective_sigmet": "iwxxm_us",
}
_VALID_LEVELS = frozenset({"wellformed", "xsd", "schematron", "gml", "codelists"})
# XSD always runs on lxml (strict, local schema copies). The Rust XSD pass accepts
# unknown elements and wrong types, so Rust keeps well-formedness and Schematron only.
_RUST_LEVELS = frozenset({"wellformed", "schematron"})
_LXML_LEVELS = frozenset({"xsd", "schematron"})


def _saxon_schematron(
    xml_content: str,
    *,
    iwxxm_version: str,
    profile: str,
    selected: tuple[str, ...],
) -> list[Issue]:
    """
    Run Schematron on Saxon, which evaluates every rule.

    Rust is the fallback engine: it leaves some rules unevaluated and reports each as
    ``SCHEMATRON_XPATH_UNSUPPORTED``. Here it only names the failed rules when Saxon
    stops at one it cannot evaluate, for example two values where a rule reads one, in
    a file that also fails XSD. The file stays rejected.

    Parameters
    ----------
    xml_content : str
        IWXXM XML.
    iwxxm_version : str
        Release line.
    profile : str
        Profile id.
    selected : tuple[str, ...]
        Selected levels.

    Returns
    -------
    list[Issue]
        Well-formedness findings when selected, then Schematron findings.
    """
    issues = run_wellformed_lxml(xml_content) if "wellformed" in selected else []
    if any(issue.code == "XML_SYNTAX_ERROR" for issue in issues):
        return issues
    found = validate_schematron_saxon(xml_content, iwxxm_version)
    issues.extend(found)
    if rust_available() and any(issue.code == "SCHEMATRON_VALIDATE_ERROR" for issue in found):
        raw_rules: list[dict[str, Any]] = cast("Any", rust_module()).validate_document(
            xml_content,
            xsd_path="",
            sch_path=str(schematron_path(iwxxm_version)),
            catalog_roots=catalog_roots(iwxxm_version, profile=profile),
            levels=["schematron"],
        )
        issues.extend(issue for issue in issues_from_rust(raw_rules) if issue.severity == "error")
    return issues


def _validate_core_levels(
    xml_content: str,
    *,
    iwxxm_version: str,
    profile: str,
    selected: tuple[str, ...],
) -> ValidationReport:
    """
    Validate core levels for annex3 / iwxxm_us profiles.

    Parameters
    ----------
    xml_content : str
        IWXXM XML.
    iwxxm_version : str
        Release line.
    profile : str
        Profile id.
    selected : tuple[str, ...]
        Selected levels.

    Returns
    -------
    ValidationReport
        Aggregate report.
    """
    rust_levels = [level for level in selected if level in _RUST_LEVELS]
    lxml_levels = [level for level in selected if level in _LXML_LEVELS]

    if profile == "iwxxm_us" and us_catalog_path() is None:
        return ValidationReport(
            ok=False,
            iwxxm_version=iwxxm_version,
            profile=profile,
            issues=[
                Issue(
                    severity="error",
                    code="US_CATALOG_NOT_FOUND",
                    message="profile=iwxxm_us but vendor iwxxm-us catalog is missing",
                    layer="xsd",
                )
            ],
        )

    only_extended = not rust_levels and not lxml_levels
    if only_extended:
        issues = _append_extended_levels([], xml_content, iwxxm_version=iwxxm_version, selected=selected)
        return report_from_issues(issues, iwxxm_version=iwxxm_version, profile=profile)

    issues: list[Issue] = []
    if "xsd" in selected:
        issues.extend(validate_xsd(xml_content, iwxxm_version, profile=profile))
    malformed = any(issue.code == "XML_SYNTAX_ERROR" for issue in issues)
    if malformed or not rust_levels:
        pass
    elif "schematron" in selected and saxon_available():
        issues.extend(_saxon_schematron(xml_content, iwxxm_version=iwxxm_version, profile=profile, selected=selected))
    elif rust_available():
        rust = rust_module()
        assert rust is not None
        try:
            sch = str(schematron_path(iwxxm_version))
        except FileNotFoundError as exc:
            return ValidationReport(
                ok=False,
                iwxxm_version=iwxxm_version,
                profile=profile,
                issues=[
                    Issue(
                        severity="error",
                        code="SCHEMA_NOT_AVAILABLE",
                        message=str(exc),
                        layer="xsd",
                    )
                ],
            )
        raw: list[dict[str, Any]] = rust.validate_document(
            xml_content,
            xsd_path="",
            sch_path=sch,
            catalog_roots=catalog_roots(iwxxm_version, profile=profile),
            levels=rust_levels,
        )
        issues.extend(issues_from_rust(raw))
    else:
        if "wellformed" in selected:
            issues.extend(run_wellformed_lxml(xml_content))
        if "schematron" in selected and not any(issue.severity == "error" for issue in issues):
            issues.extend(validate_schematron(xml_content, iwxxm_version))

    merged = _append_extended_levels(issues, xml_content, iwxxm_version=iwxxm_version, selected=selected)
    return report_from_issues(merged, iwxxm_version=iwxxm_version, profile=profile)


def _validate_iwxxm(
    xml_content: str,
    *,
    iwxxm_version: str,
    profile: str = "annex3",
    levels: Sequence[str] | None = None,
    product: str | None = None,
) -> ValidationReport:
    """
    Validate IWXXM XML: strict lxml XSD, then full Schematron on SaxonC-HE.

    Without ``saxonche`` the Schematron check falls back to
    ``iwxxm_validate._rust.validate_document`` (partial: each rule it cannot
    evaluate is a ``SCHEMATRON_XPATH_UNSUPPORTED`` warning). With neither engine
    it reports ``SCHEMATRON_SKIPPED`` (D-S014-T33-crates / E10-36).

    Parameters
    ----------
    xml_content :
        IWXXM XML document.
    iwxxm_version :
        Release line (e.g. ``2023-1``).
    profile :
        ``annex3`` (default), ``iwxxm_us``, or ``ca_eccc`` (MSC operational line).
    levels :
        Subset of ``wellformed``, ``xsd``, ``schematron``, ``gml``, ``codelists``.
        Default runs ``xsd`` and ``schematron``.
    product :
        API product enum for Canadian extension XSD selection when ``profile=ca_eccc``.

    Returns
    -------
    ValidationReport
        ``ok`` is ``False`` when any error-severity issue is present.
        Saxon and Rust Schematron do **not** emit ``SCHEMATRON_SKIPPED``.
    """
    if profile not in _VALID_PROFILES:
        return ValidationReport(
            ok=False,
            iwxxm_version=iwxxm_version,
            profile=profile,
            issues=[
                Issue(
                    severity="error",
                    code="INVALID_PROFILE",
                    message=f"Unknown profile {profile!r}; expected annex3|iwxxm_us|ca_eccc",
                    layer="xsd",
                )
            ],
        )
    engine = _ENGINE_PROFILE.get(profile)
    if engine is not None:
        report = _validate_iwxxm(
            xml_content,
            iwxxm_version=iwxxm_version,
            profile=engine,
            levels=levels,
            product=product,
        )
        return ValidationReport(
            ok=report.ok,
            iwxxm_version=report.iwxxm_version,
            profile=profile,
            issues=report.issues,
            stages=report.stages,
        )

    selected = tuple(levels) if levels is not None else _DEFAULT_LEVELS
    unknown = [level for level in selected if level not in _VALID_LEVELS]
    if unknown:
        return ValidationReport(
            ok=False,
            iwxxm_version=iwxxm_version,
            profile=profile,
            issues=[
                Issue(
                    severity="error",
                    code="INVALID_LEVELS",
                    message=f"Unknown validation levels: {unknown}",
                    layer="xsd",
                )
            ],
        )

    iwxxm_version, rejection = apply_declared_package(
        xml_content,
        profile=profile,
        iwxxm_version=iwxxm_version,
    )
    if rejection is not None:
        return ValidationReport(
            ok=False,
            iwxxm_version=iwxxm_version,
            profile=profile,
            issues=[rejection],
        )

    try:
        assert_pin_schematron_match(iwxxm_version)
    except PinSchError as exc:
        return ValidationReport(
            ok=False,
            iwxxm_version=iwxxm_version,
            profile=profile,
            issues=[
                Issue(
                    severity="error",
                    code="PIN_SCH_MISMATCH",
                    message=str(exc),
                    layer="schematron",
                )
            ],
        )

    if profile == "ca_eccc":
        if ca_xsd_path() is None:
            return ValidationReport(
                ok=False,
                iwxxm_version=iwxxm_version,
                profile=profile,
                issues=[
                    Issue(
                        severity="error",
                        code="CA_SCHEMA_NOT_FOUND",
                        message="profile=ca_eccc but vendor iwxxm-ca schema pin is missing",
                        layer="xsd",
                    )
                ],
            )
        if iwxxm_version != CA_ECCC_IWXXM_VERSION:
            return ValidationReport(
                ok=False,
                iwxxm_version=iwxxm_version,
                profile=profile,
                issues=[
                    Issue(
                        severity="error",
                        code="INVALID_IWXXM_VERSION",
                        message=(
                            f"profile=ca_eccc requires iwxxm_version {CA_ECCC_IWXXM_VERSION!r}, got {iwxxm_version!r}"
                        ),
                        layer="wmo_xsd",
                    )
                ],
            )
        core_levels = tuple(level for level in selected if level in _RUST_LEVELS | _LXML_LEVELS)
        report = validate_ca_eccc_layered(
            xml_content,
            iwxxm_version=iwxxm_version,
            product=product,
            levels=core_levels or selected,
        )
        merged = _append_extended_levels(
            list(report.issues), xml_content, iwxxm_version=iwxxm_version, selected=selected
        )
        ok = not any(issue.severity == "error" for issue in merged)
        return ValidationReport(
            ok=ok,
            iwxxm_version=iwxxm_version,
            profile=profile,
            issues=merged,
            stages=report.stages,
        )

    return _validate_core_levels(
        xml_content,
        iwxxm_version=iwxxm_version,
        profile=profile,
        selected=selected,
    )


def validate_iwxxm(
    xml_content: str,
    *,
    iwxxm_version: str,
    profile: str = "annex3",
    levels: Sequence[str] | None = None,
    product: str | None = None,
    output_policy_id: str | None = None,
) -> ValidationReport:
    """
    Validate IWXXM XML, then apply an output policy when ``output_policy_id`` is set.

    Empty ``select`` keeps every Schematron assert. Disabled assert ids are omitted.
    XSD, well-formed, and skipped-Schematron issues always remain.


    Parameters
    ----------
    xml_content : str
        XML text.
    iwxxm_version : str
        IWXXM release line.
    profile : str, optional
        Profile id. By default ``'annex3'``.
    levels : Sequence[str] or None, optional
        Levels. By default ``None``.
    product : str or None, optional
        Product id. By default ``None``.
    output_policy_id : str or None, optional
        Output policy ID. By default ``None``.

    Returns
    -------
    ValidationReport
        Validate IWXXM XML, then apply an output policy when ``output_policy_id`` is set.
    """
    report = _validate_iwxxm(
        xml_content,
        iwxxm_version=iwxxm_version,
        profile=profile,
        levels=levels,
        product=product,
    )
    if output_policy_id is None or not output_policy_id.strip():
        return report
    from iwxxm_validate.policy_apply import apply_output_policy_to_report

    return apply_output_policy_to_report(report, output_policy_id, profile=profile)


__all__ = ["validate_iwxxm"]
