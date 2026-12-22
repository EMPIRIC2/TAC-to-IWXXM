"""Station filter and typeahead helpers for station health (F39 / FR-081).

Shared by the in-memory and Postgres stores and by the HTTP routers so the
``icao`` list filter, the ``q`` free-text filter, and the typeahead ordering
behave the same in every store. [Corpus: api §Station health]
"""

from __future__ import annotations

import re
from collections.abc import Iterable, Mapping
from typing import Any, Final

ICAO_FILTER_MAX_ENTRIES: Final[int] = 50
QUERY_MAX_LENGTH: Final[int] = 32

_ICAO_ENTRY_RE: Final[re.Pattern[str]] = re.compile(r"^[A-Z0-9]{2,4}\*?$")
_LIKE_ESCAPE_RE: Final[re.Pattern[str]] = re.compile(r"([\\%_])")


def parse_icao_filter(raw: str | None) -> tuple[str, ...] | None:
    """
    Parse a comma-separated ICAO list into normalised filter entries.

    Each entry is 2-4 characters ``[A-Z0-9]`` (case-insensitive) with an
    optional trailing ``*`` for a prefix match (``MK*``).

    Parameters
    ----------
    raw : str | None
        Raw ``icao`` query value.

    Returns
    -------
    tuple[str, ...] | None
        Upper-cased entries, or ``None`` when the filter is absent or blank.

    Raises
    ------
    ValueError
        When an entry is malformed or the list has more than 50 entries.

    Examples
    --------
    >>> parse_icao_filter("ttpp, mk*")
    ('TTPP', 'MK*')
    >>> parse_icao_filter("") is None
    True
    """
    if raw is None or not raw.strip():
        return None
    entries = [part.strip().upper() for part in raw.split(",") if part.strip()]
    if len(entries) > ICAO_FILTER_MAX_ENTRIES:
        raise ValueError(f"icao accepts at most {ICAO_FILTER_MAX_ENTRIES} entries")
    for entry in entries:
        if not _ICAO_ENTRY_RE.match(entry):
            raise ValueError(
                "icao entries must be 2-4 letters or digits with an optional trailing * (for example TTPP or MK*)"
            )
    return tuple(entries)


def normalize_query(raw: str | None) -> str | None:
    """
    Normalise the ``q`` free-text filter.

    Parameters
    ----------
    raw : str | None
        Raw ``q`` query value.

    Returns
    -------
    str | None
        Trimmed lower-case query, or ``None`` when the raw value is ``None``
        or empty.

    Raises
    ------
    ValueError
        When the trimmed value is longer than 32 characters, or when a
        non-empty raw value trims to nothing.

    Examples
    --------
    >>> normalize_query(" Piarco ")
    'piarco'
    >>> normalize_query(None) is None
    True
    """
    if raw is None or raw == "":
        return None
    query = raw.strip().lower()
    if not query:
        raise ValueError("q must contain at least one character")
    if len(query) > QUERY_MAX_LENGTH:
        raise ValueError(f"q must be at most {QUERY_MAX_LENGTH} characters")
    return query


def icao_matches(icao: str, icao_filter: tuple[str, ...] | None) -> bool:
    """
    Test one ICAO against a parsed ``icao`` filter.

    Parameters
    ----------
    icao : str
        Station ICAO (any case).
    icao_filter : tuple[str, ...] | None
        Output of :func:`parse_icao_filter`.

    Returns
    -------
    bool
        ``True`` when the filter is absent or any entry matches.

    Examples
    --------
    >>> icao_matches("MKJP", ("MK*",))
    True
    """
    if icao_filter is None:
        return True
    code = icao.strip().upper()
    for entry in icao_filter:
        if entry.endswith("*"):
            if code.startswith(entry[:-1]):
                return True
        elif code == entry:
            return True
    return False


def query_matches(icao: str, name: str | None, query: str | None) -> bool:
    """
    Test one station against the ``q`` filter (ICAO prefix or name substring).

    Parameters
    ----------
    icao : str
        Station ICAO.
    name : str | None
        Optional station name.
    query : str | None
        Output of :func:`normalize_query`.

    Returns
    -------
    bool
        ``True`` when the query is absent or matches.

    Examples
    --------
    >>> query_matches("TTPP", "Piarco Intl", "arco")
    True
    """
    if query is None:
        return True
    if icao.strip().lower().startswith(query):
        return True
    return bool(name) and query in str(name).lower()


def _search_rank(row: Mapping[str, Any], query: str) -> tuple[int, str]:
    """
    Sort key for typeahead rows: exact ICAO, ICAO prefix, then name match.

    Parameters
    ----------
    row : Mapping[str, Any]
        Registry row with ``icao`` and ``name``.
    query : str
        Normalised query.

    Returns
    -------
    tuple[int, str]
        Rank class and upper-case ICAO for A-Z ordering within a class.
    """
    code = str(row.get("icao") or "").upper()
    if code.lower() == query:
        return (0, code)
    if code.lower().startswith(query):
        return (1, code)
    return (2, code)


def rank_search_matches(
    rows: Iterable[Mapping[str, Any]],
    query: str,
    *,
    limit: int,
) -> list[dict[str, Any]]:
    """
    Filter and order registry rows for the typeahead response.

    Parameters
    ----------
    rows : Iterable[Mapping[str, Any]]
        Registry rows with ``icao``, ``name`` and ``country``.
    query : str
        Normalised query (see :func:`normalize_query`).
    limit : int
        Maximum rows to return.

    Returns
    -------
    list[dict[str, Any]]
        Rows ordered exact ICAO first, then ICAO prefix A-Z, then name A-Z.

    Examples
    --------
    >>> rank_search_matches([{"icao": "TTPP", "name": None, "country": None}], "tt", limit=5)[0]["icao"]
    'TTPP'
    """
    matches = [
        {
            "icao": str(row.get("icao") or "").strip().upper(),
            "name": row.get("name"),
            "country": row.get("country"),
        }
        for row in rows
        if query_matches(str(row.get("icao") or ""), row.get("name"), query)
    ]
    matches.sort(key=lambda row: _search_rank(row, query))
    return matches[: max(1, int(limit))]


def _like_escape(value: str) -> str:
    r"""
    Escape SQL ``LIKE`` wildcards in a literal fragment.

    Parameters
    ----------
    value : str
        Literal text.

    Returns
    -------
    str
        Text with ``\``, ``%`` and ``_`` escaped by a backslash.

    Examples
    --------
    >>> _like_escape("50%")
    '50\\%'
    """
    return _LIKE_ESCAPE_RE.sub(r"\\\1", value)


def registry_filter_sql(
    icao_filter: tuple[str, ...] | None,
    query: str | None,
) -> tuple[str, dict[str, str]]:
    """
    Build a ``station_registry`` WHERE fragment for the ``icao`` / ``q`` filters.

    Parameters
    ----------
    icao_filter : tuple[str, ...] | None
        Output of :func:`parse_icao_filter`.
    query : str | None
        Output of :func:`normalize_query`.

    Returns
    -------
    tuple[str, dict[str, str]]
        SQL fragment without the ``WHERE`` keyword (empty when no filter) and
        its bind parameters. Prefix entries use ``LIKE``; the ``q`` filter
        matches ``UPPER(icao)`` by prefix or ``LOWER(name)`` by substring.

    Examples
    --------
    >>> registry_filter_sql(("TTPP",), None)
    ('UPPER(icao) = :icao_0', {'icao_0': 'TTPP'})
    """
    clauses: list[str] = []
    params: dict[str, str] = {}
    if icao_filter:
        parts: list[str] = []
        for index, entry in enumerate(icao_filter):
            key = f"icao_{index}"
            if entry.endswith("*"):
                parts.append(f"UPPER(icao) LIKE :{key}")
                params[key] = f"{_like_escape(entry[:-1])}%"
            else:
                parts.append(f"UPPER(icao) = :{key}")
                params[key] = entry
        joined = " OR ".join(parts)
        clauses.append(joined if len(parts) == 1 else f"({joined})")
    if query:
        escaped = _like_escape(query)
        clauses.append("(UPPER(icao) LIKE :q_prefix OR LOWER(COALESCE(name, '')) LIKE :q_name)")
        params["q_prefix"] = f"{escaped.upper()}%"
        params["q_name"] = f"%{escaped}%"
    return " AND ".join(clauses), params


__all__ = [
    "ICAO_FILTER_MAX_ENTRIES",
    "QUERY_MAX_LENGTH",
    "icao_matches",
    "normalize_query",
    "parse_icao_filter",
    "query_matches",
    "rank_search_matches",
    "registry_filter_sql",
]
