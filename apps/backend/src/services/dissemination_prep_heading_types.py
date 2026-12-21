"""Input shapes for the bulletin heading builder (FR-096) [Corpus: api].

Protocols only, so the builder takes request models and stored rows alike.
"""

from __future__ import annotations

from typing import Protocol


class ReportLike(Protocol):
    """Shape of one report in a heading request.

    Attributes
    ----------
    product : str
        ``METAR``, ``SPECI`` or ``TAF``.
    tac : str
        Report text.
    """

    @property
    def product(self) -> str:
        """Report product."""
        ...

    @property
    def tac(self) -> str:
        """Report text."""
        ...


class DefaultsLike(Protocol):
    """Shape of a station default row.

    Attributes
    ----------
    metar_ttaaii : str | None
        METAR heading start.
    taf_ttaaii : str | None
        TAF heading start.
    cccc : str | None
        Originator.
    """

    @property
    def metar_ttaaii(self) -> str | None:
        """METAR heading start."""
        ...

    @property
    def taf_ttaaii(self) -> str | None:
        """TAF heading start."""
        ...

    @property
    def cccc(self) -> str | None:
        """Originator."""
        ...


__all__ = ["DefaultsLike", "ReportLike"]
