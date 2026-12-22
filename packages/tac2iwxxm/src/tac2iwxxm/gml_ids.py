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

_GML_ID = re.compile(r'gml:id="([^"]+)"')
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
    >>> f'xlink:href="#{_GML_ID.findall(out)[0]}"' in out
    True
    """
    renamed = {
        readable: uuid_for_gml_id(readable, seed)
        for readable in set(_GML_ID.findall(xml))
        if _UUID_ID.fullmatch(readable) is None
    }

    # Whole quoted values are swapped, so one id never matches inside a longer one.
    for readable, renamed_id in renamed.items():
        xml = xml.replace(f'gml:id="{readable}"', f'gml:id="{renamed_id}"')
        xml = xml.replace(f'xlink:href="#{readable}"', f'xlink:href="#{renamed_id}"')
    return xml


__all__ = ["uuid_for_gml_id", "uuid_gml_ids"]
