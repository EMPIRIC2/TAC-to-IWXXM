"""Maintainable TAC lint issue registry."""

from __future__ import annotations

from tac_validate.issue_registry.lookup import (
    ISSUES,
    by_code,
    catalog_entries,
    format_operator_message,
    issue_from,
)
from tac_validate.issue_registry.spec import IssueSpec

__all__ = [
    "ISSUES",
    "IssueSpec",
    "by_code",
    "catalog_entries",
    "format_operator_message",
    "issue_from",
]
