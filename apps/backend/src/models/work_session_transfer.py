"""History export and import: one JSON format for guests and signed-in operators.

The format is the one the browser store already writes
(``tac-work-sessions-export-v1``), so a file exported on one device imports
on another, signed in or not.

[Corpus: api §Work sessions] [Corpus: fr FR-088 FR-089] (session brief TR-12)
"""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from .work_session import (
    WorkSession,
    WorkSessionProduct,
    WorkSessionStatus,
    _normalize_product_value,
    sanitize_work_session_title,
)

EXPORT_SCHEMA_ID = "tac-work-sessions-export-v1"
#: Largest import body, in bytes.
MAX_IMPORT_BYTES = 5 * 1024 * 1024
#: Most sessions one import may hold.
MAX_IMPORT_SESSIONS = 500


class WorkSessionImportRow(BaseModel):
    """
    One session in an import file. Ids and owners in the file are ignored.

    Attributes
    ----------
    product : WorkSessionProduct
        Product id.
    status : WorkSessionStatus
        Lifecycle status; ``wip`` is stored as ``draft``.
    title : str
        Plain title.
    manual_tac : str
        Report text.
    converted_results, errors, issues : list
        Convert output kept with the session.
    conversion_params : dict
        Options used to convert.
    deleted_at : datetime | None
        Kept, so a trashed session stays in the trash.
    """

    model_config = ConfigDict(extra="ignore")

    product: WorkSessionProduct
    status: WorkSessionStatus = WorkSessionStatus.DRAFT
    title: str = Field(default="", max_length=500)
    manual_tac: str = Field(default="", max_length=200_000)
    converted_results: list[dict[str, Any]] = Field(default_factory=list)
    errors: list[str] = Field(default_factory=list)
    issues: list[dict[str, Any]] = Field(default_factory=list)
    conversion_params: dict[str, Any] = Field(default_factory=dict)
    deleted_at: datetime | None = None

    @field_validator("product", mode="before")
    @classmethod
    def _normalize_product(cls, value: object) -> object:
        """
        Lower-case the product id.

        Parameters
        ----------
        value : object
            Raw product.

        Returns
        -------
        object
            Normalized product.
        """
        return _normalize_product_value(value)

    @field_validator("title", mode="before")
    @classmethod
    def _sanitize_title(cls, value: object) -> object:
        """
        Strip markup from the title.

        Parameters
        ----------
        value : object
            Raw title.

        Returns
        -------
        object
            Plain title.
        """
        cleaned = sanitize_work_session_title(value)
        return "" if cleaned is None else cleaned


class WorkSessionImport(BaseModel):
    """
    Body for ``POST /api/v1/work-sessions/import``.

    Attributes
    ----------
    schema_id : str
        Must be ``tac-work-sessions-export-v1`` (JSON key ``schema``).
    exported_at : datetime | None
        When the file was written.
    sessions : list[WorkSessionImportRow]
        Sessions to add, at most 500.
    """

    model_config = ConfigDict(populate_by_name=True)

    schema_id: Literal["tac-work-sessions-export-v1"] = Field(alias="schema")
    exported_at: datetime | None = None
    sessions: list[WorkSessionImportRow] = Field(max_length=MAX_IMPORT_SESSIONS)


class WorkSessionExport(BaseModel):
    """
    Response of ``GET /api/v1/work-sessions/export``.

    Attributes
    ----------
    schema_id : str
        ``tac-work-sessions-export-v1`` (JSON key ``schema``).
    exported_at : datetime
        When the export was made.
    sessions : list[WorkSession]
        Every session of the operator, trash included, newest first.
    """

    model_config = ConfigDict(populate_by_name=True)

    schema_id: Literal["tac-work-sessions-export-v1"] = Field(default=EXPORT_SCHEMA_ID, alias="schema")
    exported_at: datetime
    sessions: list[WorkSession]


class WorkSessionImportResult(BaseModel):
    """
    Response of ``POST /api/v1/work-sessions/import``.

    Attributes
    ----------
    imported : int
        Sessions added.
    """

    imported: int = Field(..., ge=0)


class WorkSessionTrashEmptied(BaseModel):
    """
    Response of ``DELETE /api/v1/work-sessions/trash``.

    Attributes
    ----------
    purged : int
        Trashed sessions deleted for good.
    """

    purged: int = Field(..., ge=0)
