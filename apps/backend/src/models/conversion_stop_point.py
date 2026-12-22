"""Where a failed convert stopped: the failing TAC group and how to fix it.

[Corpus: api §POST /api/v1/convert] [Corpus: fr FR-085] (session brief TR-11)
"""

from __future__ import annotations

from pydantic import BaseModel, Field


class ConvertStopPoint(BaseModel):
    """
    First blocking finding of a convert, placed on one TAC group.

    Attributes
    ----------
    code : str | None
        Rule code of the blocking finding.
    message : str
        Plain message of the blocking finding.
    group_index : int
        One-based position of the failing group in the report.
    group_count : int
        Number of groups in the report.
    group_role : str
        Plain name of what the group holds, for example ``station identifier``.
    token : str
        TAC text of the failing group.
    start : int
        Inclusive character offset of the group in the TAC.
    end : int
        Exclusive character offset of the group in the TAC.
    fix_hint : str
        One sentence that says how to fix the group.
    unchecked_groups : int
        Groups after the failing group that were not checked.
    """

    code: str | None = Field(default=None, description="Rule code of the blocking finding")
    message: str = Field(..., description="Plain message of the blocking finding")
    group_index: int = Field(..., ge=1, description="One-based position of the failing group")
    group_count: int = Field(..., ge=1, description="Number of groups in the report")
    group_role: str = Field(..., description="Plain name of what the group holds")
    token: str = Field(..., description="TAC text of the failing group")
    start: int = Field(..., ge=0, description="Inclusive character offset of the group")
    end: int = Field(..., ge=0, description="Exclusive character offset of the group")
    fix_hint: str = Field(..., description="How to fix the group")
    unchecked_groups: int = Field(..., ge=0, description="Groups after the failing group that were not checked")
