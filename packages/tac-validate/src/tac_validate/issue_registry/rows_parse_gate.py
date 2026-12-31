"""Issues about the text as a whole: product, heading and end mark."""

from __future__ import annotations

from tac_validate.issue_registry.spec import IssueSpec, row

PARSE_GATE_ISSUES: tuple[IssueSpec, ...] = (
    row(
        "UNKNOWN_PRODUCT",
        "error",
        "Product {product!r} is not supported. Use one of: {expected}.",
        tags=("parse_gate",),
    ),
    row(
        "EMPTY_TAC",
        "error",
        "The TAC text is empty. Paste or load a report before conversion.",
        tags=("parse_gate", "body"),
    ),
    row(
        "MISSING_PRODUCT_KEYWORD",
        "error",
        "This {product} must include one of these keywords: {keywords}.",
        tags=("parse_gate", "header"),
    ),
    row(
        "INVALID_AHL",
        "error",
        "The WMO abbreviated heading is not valid. Correct the heading before conversion.",
        tags=("bulletin", "ahl", "parse_gate"),
    ),
    row(
        "MISSING_TERMINATOR",
        "info",
        "Bulletin reports should end with '='. Add the terminator before you publish.",
        tags=("terminator", "metar", "speci", "taf"),
    ),
)
