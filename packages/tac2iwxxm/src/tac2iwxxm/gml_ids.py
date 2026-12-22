"""Write every ``gml:id`` as ``uuid.<UUID version 4>`` (IWXXM rule Common.BasicReport-3).

The emitters name ids for people (``t.issue``, ``ad.kjfk``). The official
Schematron of IWXXM 2021-2 and later rejects those: every ``gml:id`` in a
report must be ``uuid.`` plus a version 4 UUID. This pass replaces each
readable id, and each ``xlink:href="#id"`` that points at it, after emit.

The UUID is derived from the TAC text and the readable id, so the same TAC
gives the same XML each time and two different reports do not share ids.

[Corpus: product §F6] [Corpus: product §F2] [Corpus: domain]
"""

from __future__ import annotations

import hashlib
import re
import uuid

_GML_ID = re.compile(r'(\bgml:id=")([^"]+)(")')
_LOCAL_HREF = re.compile(r'(\bxlink:href="#)([^"]+)(")')
_UUID_ID = re.compile(r"uuid\.[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}")


def uuid_for_gml_id(readable_id: str, seed: str) -> str:
    """
    Return the ``uuid.<UUID version 4>`` id for one readable id.

    Parameters
    ----------
    readable_id : str
        Id the emitter wrote, for example ``t.issue``.
    seed : str
        Text that identifies the report (the TAC).

    Returns
    -------
    str
        The same value for the same ``readable_id`` and ``seed``.

    Examples
    --------
    >>> uuid_for_gml_id("t.issue", "METAR KJFK 121251Z") == uuid_for_gml_id("t.issue", "METAR KJFK 121251Z")
    True
    >>> uuid_for_gml_id("t.issue", "A") == uuid_for_gml_id("t.issue", "B")
    False
    """
    digest = hashlib.sha256(f"{seed}\x00{readable_id}".encode()).digest()
    return f"uuid.{uuid.UUID(bytes=digest[:16], version=4)}"


def uuid_gml_ids(xml: str, seed: str) -> str:
    """
    Replace every readable ``gml:id`` in ``xml`` and the local links to it.

    Parameters
    ----------
    xml : str
        IWXXM document from an emitter.
    seed : str
        Text that identifies the report (the TAC).

    Returns
    -------
    str
        Document where each ``gml:id`` is ``uuid.<UUID version 4>``. An id that
        already has that form stays as it is.

    Examples
    --------
    >>> out = uuid_gml_ids('<a gml:id="t.obs"/><b xlink:href="#t.obs"/>', "METAR")
    >>> "t.obs" in out
    False
    >>> _GML_ID.search(out).group(2) == _LOCAL_HREF.search(out).group(2)
    True
    """
    renamed = {
        readable: uuid_for_gml_id(readable, seed)
        for readable in {match.group(2) for match in _GML_ID.finditer(xml)}
        if _UUID_ID.fullmatch(readable) is None
    }

    def swap(match: re.Match[str]) -> str:
        """
        Return the attribute with its id replaced when the id was renamed.

        Parameters
        ----------
        match : re.Match[str]
            One ``gml:id`` or local ``xlink:href`` attribute.

        Returns
        -------
        str
            Attribute text.
        """
        return f"{match.group(1)}{renamed.get(match.group(2), match.group(2))}{match.group(3)}"

    return _LOCAL_HREF.sub(swap, _GML_ID.sub(swap, xml))


__all__ = ["uuid_for_gml_id", "uuid_gml_ids"]
