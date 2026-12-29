"""Library asset read model (first-party or custom)."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field

LibraryKindLiteral = Literal[
    "conversion",
    "tac_validation",
    "iwxxm_validation",
    "dissemination",
    "decoding",
]


class LibraryAssetOut(BaseModel):
    """
    First-party or custom library asset.

    Attributes
    ----------
    _ : object
        See implementation.
    """

    id: str
    kind: LibraryKindLiteral
    name: str
    access: Literal["first_party", "custom"]
    engine_profile_id: str
    attached_national_line: str
    body: dict[str, Any] = Field(default_factory=dict)
    fork_of: str | None = None
    user_id: UUID | None = None
    slug: str | None = None
    shared: bool = False
    created_at: datetime | None = None
    updated_at: datetime | None = None
    yaml_body: str | None = None
    status: Literal["draft", "activated"] = "draft"
    schema_version: int = 1
