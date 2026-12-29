"""Check an IWXXM document: XML, schema, business rules, links and code lists.

[Corpus: api §validate] [Corpus: fr FR-105]
"""

from __future__ import annotations

from iwxxm_validate import validate_iwxxm
from iwxxm_validate.models import Issue as PackageIssue
from tac2iwxxm.profile_resolve import resolve_validation_policies

from src.models.public_api import (
    Issue,
    ReadableValue,
    Step,
    StepResult,
    ValidateRequest,
    ValidateResponse,
    ValidateSteps,
)
from src.schemas.validation import ValidationLayer
from src.services.tac_findings import severity_of
from src.services.validation_orchestrator import get_validation_orchestrator
from src.utilities.iwxxm_readable_decode import readable_decode_from_iwxxm

_PROFILE = "annex3"
_LAYER_STEPS: dict[ValidationLayer, Step] = {
    ValidationLayer.XML_WELLFORMED: "xml",
    ValidationLayer.GML_REFERENCES: "references",
    ValidationLayer.WMO_CODELISTS: "codes",
}
_PACKAGE_STEPS: dict[str, Step] = {"xsd": "xsd", "schematron": "schematron"}
# One rule code per check: the message has the details, and the code is in the rule catalog.
_STEP_CODES: dict[Step, str] = {
    "xml": "XML_WELLFORMED",
    "xsd": "XML_SCHEMA",
    "schematron": "SCHEMATRON",
    "references": "GML_REFERENCES",
    "codes": "WMO_CODELISTS",
}
# After these findings the validator does not run the rules that follow.
_OTHER_VERSION = "DECLARED_PACKAGE_NOT_ALLOWED"
_VERSION_HINT = "Set iwxxm_version to the version of the document. The namespace of the document names it."
_STOPS = frozenset({"XML_SYNTAX_ERROR", _OTHER_VERSION})
_NOT_CHECKED = "SCHEMATRON_XPATH_UNSUPPORTED"


def _package_issue(item: PackageIssue, version: str) -> Issue:
    """
    Return a finding of the validator package as an API issue.

    Parameters
    ----------
    item : PackageIssue
        Issue of ``iwxxm_validate``.
    version : str
        IWXXM version of the request.

    Returns
    -------
    Issue
        API issue.
    """
    if item.code == _OTHER_VERSION:
        message = f"The document is not IWXXM {version}."
        return Issue(code="XML_SCHEMA", severity="error", message=message, hint=_VERSION_HINT, step="xsd")
    step = "xml" if item.code == "XML_SYNTAX_ERROR" else _PACKAGE_STEPS[item.layer]
    # A failed business rule carries the id of the rule in place of a code.
    rule = f"{item.code}: " if step == "schematron" and "." in item.code else ""
    return Issue(
        code=_NOT_CHECKED if item.code == _NOT_CHECKED else _STEP_CODES[step],
        severity=severity_of(item.severity),
        message=rule + item.message,
        step=step,
        start=item.start,
        end=item.end,
    )


def _step_result(step: Step, issues: list[Issue], *, ran: bool) -> StepResult:
    """
    Tell how one check of the validator package ended.

    Parameters
    ----------
    step : Step
        ``xsd`` or ``schematron``.
    issues : list[Issue]
        Findings of the package.
    ran : bool
        Whether the package ran this check.

    Returns
    -------
    StepResult
        ``failed`` with an error, ``skipped`` when it did not run, else ``passed``.
    """
    if any(item.step == step and item.severity == "error" for item in issues):
        return "failed"
    return "passed" if ran else "skipped"


def validate_document(request: ValidateRequest) -> ValidateResponse:
    """
    Run every check on one document.

    Parameters
    ----------
    request : ValidateRequest
        Document and IWXXM version.

    Returns
    -------
    ValidateResponse
        Result of each check, the findings and the main values.
    """
    report = validate_iwxxm(
        request.iwxxm,
        iwxxm_version=request.iwxxm_version,
        profile=_PROFILE,
        levels=("xsd", "schematron"),
        output_policy_id=resolve_validation_policies(_PROFILE).iwxxm_output_policy_id,
    )
    package = [_package_issue(item, request.iwxxm_version) for item in report.issues]
    codes = {item.code for item in report.issues}
    layers = get_validation_orchestrator().validate_complete(
        tac_text="",
        xml_content=request.iwxxm,
        version=request.iwxxm_version,
        layers=list(_LAYER_STEPS),
        stop_on_error=False,
    )
    failed = {_LAYER_STEPS[layer] for layer in layers.layers_failed}
    passed = {_LAYER_STEPS[layer] for layer in layers.layers_passed}
    results: dict[str, StepResult] = {
        step: "failed" if step in failed else "passed" if step in passed else "skipped"
        for step in _LAYER_STEPS.values()
    }
    # Nothing else can be checked in text that is not XML, so only that fault is listed.
    if "xml" in failed:
        results.update(references="skipped", codes="skipped")
    own = [
        Issue(
            code=_STEP_CODES[_LAYER_STEPS[item.layer]],
            severity=severity_of(item.level),
            message=item.message,
            hint=item.suggestion,
            step=_LAYER_STEPS[item.layer],
        )
        for item in layers.all_issues
        if "xml" not in failed or _LAYER_STEPS[item.layer] == "xml"
    ]
    return ValidateResponse(
        ok=layers.is_valid and report.ok,
        steps=ValidateSteps(
            xml=results["xml"],
            xsd=_step_result("xsd", package, ran="XML_SYNTAX_ERROR" not in codes),
            schematron=_step_result("schematron", package, ran=not codes & _STOPS),
            references=results["references"],
            codes=results["codes"],
        ),
        issues=[*own, *(item for item in package if item.step != "xml")],
        values=[
            ReadableValue(value=item.code, explanation=item.explanation)
            for item in readable_decode_from_iwxxm(request.iwxxm).segments
        ],
    )


__all__ = ["validate_document"]
