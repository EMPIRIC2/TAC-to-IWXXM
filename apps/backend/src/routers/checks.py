"""``POST /lint-tac``, ``/decode-tac`` and ``/validate``.

[Corpus: api §lint-tac §decode-tac §validate] [Corpus: fr FR-105]
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, Response

from src.api_errors import require_json
from src.models.public_api import (
    DecodeRequest,
    DecodeResponse,
    LintRequest,
    LintResponse,
    ValidateRequest,
    ValidateResponse,
)
from src.msgspec_http import msgspec_json_response
from src.services.convert_reports import converter_findings, unique_findings
from src.services.decode_report import decode_report
from src.services.tac_findings import lint_findings, partial_decode_finding
from src.services.validate_document import validate_document
from src.utilities.tac_input import manual_entries_with_offsets
from tac2iwxxm import BulletinSplitError, decode_tac, split_bulletin

router = APIRouter(
    prefix="/api/v1",
    tags=["Convert and check"],
    dependencies=[Depends(require_json)],
    responses={415: {"description": "The request is not JSON"}},
)


def _is_bulletin(tac: str, product: str) -> bool:
    """
    Tell whether the text has a bulletin heading.

    Parameters
    ----------
    tac : str
        TAC text.
    product : str
        TAC product in upper case.

    Returns
    -------
    bool
        True for a bulletin.
    """
    try:
        split_bulletin(tac, product=product)
    except BulletinSplitError:
        return False
    return True


@router.post("/lint-tac", response_model=LintResponse, summary="Check TAC")
async def lint_tac(body: LintRequest) -> Response:
    """
    Check TAC against the ICAO and WMO rules, and tell what a conversion would leave out.

    Nothing is recorded: a check is not a conversion.

    Parameters
    ----------
    body : LintRequest
        TAC and product.

    Returns
    -------
    Response
        Findings.
    """
    product = body.product.upper()
    findings = lint_findings(body.tac, product)
    # The decoder reads one report, so the other reports of a bulletin would look undecoded.
    if not _is_bulletin(body.tac, product):
        partial = partial_decode_finding(decode_tac(body.tac, product=product).residuals)
        if partial is not None:
            findings.append(partial)
        if len(manual_entries_with_offsets(body.tac, product)) == 1:
            left_out = converter_findings(body.tac, body.product)
            findings += [item for item in left_out if partial is None or item.code != partial.code]
    findings = unique_findings(findings)
    answer = LintResponse(
        ok=all(item.severity != "error" for item in findings),
        issues=[item.issue() for item in findings],
    )
    return msgspec_json_response(answer)


@router.post("/decode-tac", response_model=DecodeResponse, summary="Decode TAC")
async def decode_tac_text(body: DecodeRequest) -> Response:
    """
    Explain each group of a report in plain words, with the IWXXM element that holds it.

    Parameters
    ----------
    body : DecodeRequest
        TAC and product.

    Returns
    -------
    Response
        Decoded groups, text that could not be decoded, and a summary.
    """
    return msgspec_json_response(decode_report(body.tac, body.product.upper()))


@router.post("/validate", response_model=ValidateResponse, summary="Validate IWXXM")
async def validate(body: ValidateRequest) -> Response:
    """
    Check an IWXXM document against the schema, the business rules and the WMO code lists.

    Parameters
    ----------
    body : ValidateRequest
        Document and IWXXM version.

    Returns
    -------
    Response
        Result of each check, and the findings.
    """
    return msgspec_json_response(validate_document(body))


__all__ = ["router"]
