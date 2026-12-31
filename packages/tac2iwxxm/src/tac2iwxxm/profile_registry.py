"""Semantic profile id registry (F35).

The wire id ``ICAO_2025`` maps to the internal emitter key ``annex3``. The former wire alias
``annex3`` was removed after 2026-10-31 ([#1025](https://github.com/EMPIRIC2/TAC-to-IWXXM/issues/1025)).
"""

from __future__ import annotations

from dataclasses import dataclass

CANONICAL_ICAO_2025 = "icao_2025"
EMIT_ANNEX3 = "annex3"
SUPPORTED_IWXXM_VERSIONS = frozenset({"2025-2", "2023-1"})


@dataclass(frozen=True, slots=True)
class ResolvedSemanticProfile:
    """
    Resolved semantic profile with canonical id and internal emit key.

    Attributes
    ----------
    canonical : str
        Canonical.
    emit_key : str
        Emit key.
    alias_used : bool
        Alias used.
    """

    canonical: str
    emit_key: str
    alias_used: bool


def normalize_profile_id(profile: str) -> str:
    """
    Normalize a wire or library profile id for lookup.

    Parameters
    ----------
    profile : str
        Profile id (e.g. ``ICAO_2025``).

    Returns
    -------
    str
        Lowercase id with hyphens as underscores.
    """
    return profile.strip().lower().replace("-", "_")


def resolve_semantic_profile(
    profile: str,
    *,
    allow_emit_key: bool = False,
) -> ResolvedSemanticProfile | None:
    """
    Resolve a semantic profile id to canonical + emitter key.

    Parameters
    ----------
    profile : str
        Canonical semantic id (for example ``ICAO_2025``).
    allow_emit_key : bool, optional
        When ``True``, also accept the internal emit key ``annex3`` for
        engine dispatch. Wire / HTTP callers must leave this ``False`` so
        the former wire alias stays rejected (#1025).

    Returns
    -------
    ResolvedSemanticProfile | None
        ``None`` when the id is unknown.
    """
    norm = normalize_profile_id(profile)
    if norm == CANONICAL_ICAO_2025 or (allow_emit_key and norm == EMIT_ANNEX3):
        return ResolvedSemanticProfile(canonical=CANONICAL_ICAO_2025, emit_key=EMIT_ANNEX3, alias_used=False)
    return None


def known_semantic_profile_ids() -> frozenset[str]:
    """
    Return all accepted semantic profile wire ids (canonical only).

    Returns
    -------
    frozenset[str]
        All accepted semantic profile wire ids (canonical only; no aliases).
    """
    return frozenset({CANONICAL_ICAO_2025})


__all__ = [
    "CANONICAL_ICAO_2025",
    "EMIT_ANNEX3",
    "SUPPORTED_IWXXM_VERSIONS",
    "ResolvedSemanticProfile",
    "known_semantic_profile_ids",
    "normalize_profile_id",
    "resolve_semantic_profile",
]
