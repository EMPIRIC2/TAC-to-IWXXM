"""Pair each decoded TAC group with the IWXXM element the converter writes.

Results shows, for one group, its plain words and an excerpt of the IWXXM
element. The decoder gives the words; ``tac2iwxxm.group_trace`` gives the
element name per group; the converter's XML gives the excerpt.

[Corpus: api §POST /api/v1/decode-tac] [Corpus: fr FR-087] (session brief TR-11)
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Protocol
from xml.dom import minidom
from xml.parsers.expat import ExpatError

from tac2iwxxm.group_trace import trace_emitted_groups

from tac2iwxxm import convert

MAX_FRAGMENT_LINES = 12
MAX_FRAGMENT_CHARS = 900
_ELLIPSIS = "…"


class SegmentLike(Protocol):
    """Decoded group with character offsets."""

    @property
    def start(self) -> int:
        """Inclusive offset."""
        ...  # pragma: no cover - protocol

    @property
    def end(self) -> int:
        """Exclusive offset."""
        ...  # pragma: no cover - protocol


@dataclass(frozen=True)
class GroupIwxxm:
    """
    IWXXM element name and excerpt for one decoded group.

    Attributes
    ----------
    element : str | None
        Local element name, or ``None`` when nothing matches.
    fragment : str | None
        XML excerpt, or ``None``.
    """

    element: str | None
    fragment: str | None


def _clip(text: str) -> str:
    """
    Cap an excerpt at a few lines and characters.

    Parameters
    ----------
    text : str
        Serialized XML.

    Returns
    -------
    str
        Excerpt, ending in an ellipsis line when cut.
    """
    lines = text.splitlines()
    clipped = "\n".join(lines[:MAX_FRAGMENT_LINES])
    if len(clipped) > MAX_FRAGMENT_CHARS:
        clipped = clipped[:MAX_FRAGMENT_CHARS].rstrip()
    if clipped != text:
        clipped = f"{clipped}\n{_ELLIPSIS}"
    return clipped


def element_fragments(xml: str) -> dict[tuple[str, int], str]:
    """
    Serialize every element of an IWXXM document by local name and occurrence.

    Parameters
    ----------
    xml : str
        IWXXM document text.

    Returns
    -------
    dict[tuple[str, int], str]
        ``(local name, occurrence)`` -> clipped XML excerpt; empty when the
        document does not parse.
    """
    try:
        document = minidom.parseString(xml.encode("utf-8"))
    except ExpatError:
        return {}
    seen: dict[str, int] = {}
    out: dict[tuple[str, int], str] = {}
    for node in document.getElementsByTagName("*"):
        local = str(node.localName or node.tagName)
        index = seen.get(local, 0)
        seen[local] = index + 1
        out[(local, index)] = _clip(_dedent(_strip_ns_decls(node.toxml())))
    return out


def _strip_ns_decls(text: str) -> str:
    """
    Drop ``xmlns`` declarations from the opening tag of an excerpt.

    Parameters
    ----------
    text : str
        Serialized XML.

    Returns
    -------
    str
        Excerpt without namespace declarations.
    """
    head, sep, rest = text.partition(">")
    kept = " ".join(part for part in head.split() if not part.startswith("xmlns"))
    return f"{kept}{sep}{rest}"


def _dedent(text: str) -> str:
    """
    Shift inner lines left so the closing tag lines up with the opening tag.

    Parameters
    ----------
    text : str
        Serialized XML.

    Returns
    -------
    str
        Excerpt with even indentation.
    """
    lines = text.split("\n")
    if len(lines) < 2:
        return text
    pad = len(lines[-1]) - len(lines[-1].lstrip(" "))
    return "\n".join([lines[0], *(line[pad:] if line[:pad].isspace() else line for line in lines[1:])])


#: Elements whose excerpt must contain the group's text to belong to it.
_IDENTIFIER_ELEMENTS = frozenset({"designator", "locationIndicatorICAO"})


def _checked(element: str, fragment: str | None, token: str) -> GroupIwxxm:
    """
    Drop a pairing the converter's trace got wrong.

    An identifier element (station, runway, sequence) whose excerpt does not
    hold the group's text belongs to another group, for example ``RERA``
    traced to a runway designator.

    Parameters
    ----------
    element : str
        Traced element local name.
    fragment : str | None
        Excerpt for that element and occurrence.
    token : str
        Group text.

    Returns
    -------
    GroupIwxxm
        The pairing, or an empty one when it does not hold.
    """
    if element in _IDENTIFIER_ELEMENTS and (fragment is None or token.strip("=- ") not in fragment):
        return GroupIwxxm(None, None)
    return GroupIwxxm(element, fragment)


def pair_segments(tac: str, product: str | None, segments: Sequence[SegmentLike]) -> list[GroupIwxxm]:
    """
    IWXXM element and excerpt for each decoded group, in segment order.

    Parameters
    ----------
    tac : str
        Report text that was decoded.
    product : str | None
        Product id (METAR, TAF, SIGMET, ...).
    segments : Sequence[SegmentLike]
        Decoded groups.

    Returns
    -------
    list[GroupIwxxm]
        One entry per segment; element and fragment are None where the
        converter writes nothing for the group or the report does not convert.
    """
    empty = [GroupIwxxm(None, None) for _ in segments]
    if not product or not tac.strip():
        return empty
    try:
        rows = trace_emitted_groups(tac, product)
        xml = convert(tac, product=product).xml or ""
    except Exception:
        return empty
    fragments = element_fragments(xml)
    paired: list[GroupIwxxm] = []
    for segment in segments:
        row = next((r for r in rows if r["start"] < segment.end and r["end"] > segment.start), None)
        if row is None:
            paired.append(GroupIwxxm(None, None))
            continue
        element = str(row["element"])
        fragment = fragments.get((element, int(row["occurrence"])))
        paired.append(_checked(element, fragment, tac[segment.start : segment.end]))
    return paired
