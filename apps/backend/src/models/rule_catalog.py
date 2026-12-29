"""Shapes of ``GET /lint-issue-catalog``. [Corpus: api §lint-issue-catalog]"""

from __future__ import annotations

from pydantic import BaseModel, Field


class LintIssueCatalogEntryModel(BaseModel):
    """
    One registry row exported by GET /api/v1/lint-issue-catalog.


    Attributes
    ----------
    _ : object
        See implementation.
    """

    code: str
    severity: str
    message_template: str
    product: str | None = None
    tags: list[str] = Field(default_factory=list)
    source_id: str | None = None
    source_url: str | None = None
    source_attribution: str | None = None
    family: str | None = Field(
        default=None,
        description="lint (TAC registry) or iwxxm (validation checks)",
    )
    source_type: str | None = Field(
        default=None,
        description="tier1, tier2, or tier3 source policy",
    )
    status: str | None = Field(
        default=None,
        description="verified, legacy_alias, or semantic_only",
    )
    semantic_identifier: str | None = Field(
        default=None,
        description="Vocabulary concept path when href is a verified landing",
    )
    last_verified: str | None = Field(
        default=None,
        description="ISO date of last HTTP check for operator source_url",
    )
    replacement_url: str | None = Field(
        default=None,
        description="Verified landing when source_url is a legacy alias",
    )
    issue_type: str | None = Field(
        default=None,
        description="Closed vocabulary: presence, structure, content, consistency, iwxxm_schema, other",
    )
    source_locator: str | None = Field(
        default=None,
        description="Section/table/page locator for the cited source",
    )
    source_access: str | None = Field(
        default=None,
        description="Operator access tier: public, paywall, login, semantic_only",
    )
    example_pass: str | None = Field(
        default=None,
        description="Verified TAC the linter accepts without this code; null = no example yet",
    )
    example_pass_why: str | None = Field(
        default=None,
        description="One-line reason the pass example is right",
    )
    example_fail: str | None = Field(
        default=None,
        description="Verified TAC for which the linter reports this code; null = no example yet",
    )
    example_fail_why: str | None = Field(
        default=None,
        description="One-line reason the fail example triggers this code",
    )
    source_name: str | None = Field(
        default=None,
        description="Human name of the cited standard (from source_id); null when unknown",
    )


class LintIssueCatalogResponse(BaseModel):
    """
    Response for GET /api/v1/lint-issue-catalog.


    Attributes
    ----------
    _ : object
        See implementation.
    """

    issues: list[LintIssueCatalogEntryModel] = Field(default_factory=list)
