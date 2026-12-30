"""Check that each group of a report is in the IWXXM or in an issue.

XSD and Schematron read only the finished IWXXM, so they cannot see a value that is
not there. This check starts from the TAC. It does not ask the parser what it read: it
looks for the value of each group in the XML, so it also finds a value that the parser
read and the writer dropped. It counts, so a second group with the same text needs a
second value. It does not check that a value is in the right element: that is the work
of the example tests.

[Corpus: product §F6] [Corpus: domain]
"""

from __future__ import annotations

import re
from collections import Counter

from tac2iwxxm.completeness_facts import (
    COMPASS,
    GROUP_RULES,
    HAS_DIGIT_OR_SOLIDUS,
    LETTER_RULES,
    PART_OF_WORD,
    TEMPORARY,
    WORD_OF_TAC,
    Facts,
    holds_angle,
    holds_direction,
)
from tac2iwxxm.geometry.reference_point import UnknownVOR, parse_vor_reference_geometry
from tac2iwxxm.models import ConvertIssue

_CONVECTIVE = tuple(
    f"{shape}{severe}{embedded}TS"
    for shape in ("AREA", "LINE", "ISOLATED")
    for severe in ("", "SVR")
    for embedded in ("", "EMBEDDED")
)
# What a word of the TAC becomes in the document. A word that is not here must be there as it is.
_BECOMES = {
    "ABV": ("ABOVE", "UNKNOWN"),
    "ACT": ("ACTIVITY", "ACT"),
    "ALL": ("ALLRUNWAYS_TRUE",),
    "AMD": ("AMENDMENT",),
    "AUTO": ("AUTOMATEDSTATION_TRUE",),
    "BECMG": ("BECOMING",),
    "CAVOK": ("CLOUDANDVISIBILITYOK_TRUE",),
    "CC": ("CORRECTION",),
    "CLR": ("SKC", "NOTHINGOFOPERATIONALSIGNIFICANCE"),
    "CNL": ("ISCANCELREPORT_TRUE",),
    "COR": ("CORRECTION",),
    "DECR": ("WEAKEN",),
    "EXER": ("EXERCISE",),
    "FCST": ("FORECAST",),
    "FRZLVL": ("FREEZINGLEVEL", "FREEZINGLEVELFORECAST"),
    "IFR": ("SFC_VIS",),
    "INTER": (TEMPORARY,),
    "INTSF": ("INTENSIFY",),
    "NC": ("NO_CHANGE",),
    "NCD": ("NOTDETECTEDBYAUTOSYSTEM", "NOTOBSERVABLE"),
    "NIL": ("MISSING", "INAPPLICABLE"),
    "NOSIG": ("NOSIGNIFICANTCHANGE",),
    "NSC": ("NOTHINGOFOPERATIONALSIGNIFICANCE",),
    "NSW": ("NOTHINGOFOPERATIONALSIGNIFICANCE",),
    "OBS": ("OBSERVATION",),
    "OTLK": ("AIRMETEVOLVINGCONDITIONEXTENSION",),
    # Thunderstorms of a United States convective SIGMET, in one code such as LineSvrEmbeddedTS.
    "TS": _CONVECTIVE,
    "EMBD": tuple(code for code in _CONVECTIVE if "EMBEDDED" in code),
    "SEV": tuple(code for code in _CONVECTIVE if "SVR" in code),
    "ISOL": tuple(code for code in _CONVECTIVE if "ISOLATED" in code),
    "STNR": ("INAPPLICABLE", "STATIONARY"),
    "TEMPO": (TEMPORARY, f"PROBABILITY_30_{TEMPORARY}", f"PROBABILITY_40_{TEMPORARY}"),
    "UNKNOWN": ("UNKNOWN", "MISSING"),
    "WKN": ("WEAKEN",),
}
# Phrases that become a code or a nil reason as a whole.
_PHRASES = tuple(
    (re.compile(rf"\b(?:{pattern})\b"), becomes)
    for pattern, becomes in (
        (r"NO\s+FURTHER\s+ADVISOR(?:Y|IES)|NO\s+MSG\s+EXP", ("INAPPLICABLE",)),
        (r"NO\s+VA\s+EXP", ("NO_VOLCANIC_ASH_EXPECTED", "NOTHINGOFOPERATIONALSIGNIFICANCE")),
        (r"NO\s+SWX\s+EXP", ("NOTHINGOFOPERATIONALSIGNIFICANCE",)),
        (r"DAYLIGHT[\s_]SIDE", ("DAYSIDE", "DAYLIGHT_SIDE")),
        (r"NOT\s+AVBL", ("NOT_AVAILABLE", "MISSING")),
        (r"NOT\s+PROVIDED", ("NOT_PROVIDED", "MISSING")),
        (r"VA\s+NOT\s+IDENTIFIABLE(?:\s+(?:FROM|FM)\s+(?:SATELLITE|STLT)(?:\s+DATA)?)?", ("NOT_IDENTIFIABLE",)),
    )
)
# Text that has no value of its own, in this order: the title of an advisory with the text before
# it, the abbreviated heading, the product line after it, the label of a line (with NIL), the end
# of a bulletin, a VONA with no ash cloud, the words that come before a value, and a height given
# twice. The NC of a tropical cyclone SIGMET is here because the WMO example leaves it out too.
_FRAME = re.compile(
    r"""(?mx)
    \A[\s\S]*?^[ \t]*(?:VA|TC|SWX)[ ]+ADVISORY\b | ^[ \t]*VONA[ \t]*$
    | \A\s*(?:\d{3}\s+)?[A-Z]{4}\d{1,2}\s+[A-Z]{4}\s+\d{6}\b[^\n]*
    | ^\s*(?:SIG[A-Z0-9]{1,3}[ ]*$ | WST[A-Z0-9]{3}(?=\s+[A-Z]{4}\s+SIGMET\b))
    | ^[ \t]*[A-Z][A-Z ]*(?:\+[ ]?\d+[ ]*HR)?[ \t]*:(?:\s*NIL\b)?
    | ^[ \t]*FCST\s+(?:PSN|MAX\s+WIND|VA\s+CLD|SWX)\s+\+\s*\d+\s*HR\s*:
    | \bNNNN\b | \bFL(?=\s+\d{3}\b)
    | \bRMK(?=\s+GFACN\d) | \bMULT(?=\s+FRZLVL\b) | \bBOUNDED\s+BY\b
    | \bNO\s+VA\s+CLD\s+PRODUCED\b
    | \bVA\s+(?:ERUPTION|CLD|ASH)\b | \bERUPTION\s+(?:AT|MT)\b | \bASH(?=\s+(?:OBS|SFC|FL)) | \bCB(?=\s+(?:OBS|FCST|TOP)\b)
    | \bFCST(?=\s+(?:AT\s+)?\d{4}Z) | \bNC(?=[\s\S]*\bTC\s+CENT) | \b(?:OF\s+)?TC\s+CENT(?:RE|ER)\b
    | \b(?:WILL\s+BE\s+ISSUED\s+BY|NO\s+LATER\s+THAN)(?=\s+\d{8}/)
    | (?<=\d)\s+(?:FT|M)\b | \(\d+\s*(?:FT|M)\)
    | \b(?:NNE|ENE|ESE|SSE|SSW|WSW|WNW|NNW|NE|SE|SW|NW|N|E|S|W)(?=\s+OF\s)
    """
)
_JOINING = frozenset(
    {
        *("METAR", "SPECI", "TAF", "SIGMET", "AIRMET", "CONVECTIVE", "VALID", "UNTIL"),
        *(
            "WI",
            "OF",
            "AND",
            "TO",
            "LINE",
            "FROM",
            "AREA",
            "AT",
            "PSN",
            "MOV",
            "TOP",
            "TOPS",
            "AMSL",
            "WS",
            "WINDS",
            "RWY",
            "RANGING",
            "ACRS",
            "ALG",
            "WA",
            "UPDT",
            "FOR",
            "BTN",
        ),
    }
)
# One element can stand for each time that a report says these words.
_ONCE = frozenset({"FCST", "OBS", "NC", "VA", "TC", "CB", "FRZLVL"})
# A SIGMET or an AIRMET has one hazard element, also when a later part names the hazard again.
_HAZARD = frozenset(
    {"SEV", "MOD", "TURB", "ICE", "MTW", "TS", "TSGR", "GR", "EMBD", "FRQ", "OBSC", "SQL", "ISOL", "OCNL", "TCU"}
)
# WMO publishes example A7-1 with a position that is not in decimal degrees and with no height
# source. The converter writes it as published, so it is not a measure of the converter.
_WMO_VONA_EXAMPLE = "a9d53294-7fcf-4a73-9dd2-63df64041800"
_POINTS = re.compile(
    r"\b(?:FROM|ALG|BOUNDED\s+BY)\s+((?:(?:\d{1,3}[NSEW]{1,3}\s+)?[A-Z]{3}(?:\s*-\s*|\s+TO\s+|(?=[\s=.]|$)))+)"
)
# Space weather templates before 2025 give the intensity with the effect, and each region can give it again.
_EFFECT_LINE = re.compile(r"(?m)^[ \t]*SWX EFFECT\s*:[^\n]*")
_INTENSITY = re.compile(r"\b(?:MOD|SEV)\b")
_QUOTED = re.compile(r'"([^"]+)"')
_REMARKS = re.compile(r"\bRMKS?\b")


def _kept(facts: Facts, word: str) -> bool:
    """
    Return whether the document holds the value of a word.

    Parameters
    ----------
    facts : Facts
        Values of the document.
    word : str
        Word of the TAC in capitals.

    Returns
    -------
    bool
        True when it does, or when the word has no value of its own.
    """
    if word in _JOINING or not any(map(str.isalnum, word)) or facts.has_text(word, *_BECOMES.get(word, ())):
        return True
    for pattern, rule in GROUP_RULES if HAS_DIGIT_OR_SOLIDUS.search(word) else LETTER_RULES:
        match = pattern.fullmatch(word)
        if match is not None:
            return rule(facts, match)
    if word.split("-")[0] in COMPASS:
        return holds_direction(facts, word)
    if word.isdigit():
        return facts.has_number(float(word))
    return all(facts.words[part] >= facts.need for part in PART_OF_WORD.findall(word))


def _reference_points(facts: Facts, text: str) -> list[tuple[int, int]]:
    """
    Find each area or line that is given from navigation aids, such as ``FROM 30SW GCK-20N FTI``.

    Parameters
    ----------
    facts : Facts
        Values of the document.
    text : str
        Report text in capitals.

    Returns
    -------
    list[tuple[int, int]]
        Place of each one that has all its points in the document.
    """
    found: list[tuple[int, int]] = []
    for chain in _POINTS.finditer(text):
        try:
            geometry = parse_vor_reference_geometry(f"FROM {chain[1]}")
        except (UnknownVOR, ValueError):
            geometry = None
        if geometry is None:
            continue
        places = str(geometry.get("pos_list") or f"{geometry.get('lat')} {geometry.get('lon')}").split()
        if all(holds_angle(facts, float(place)) for place in places):
            found.append(chain.span())
    return found


def _repeated_intensities(text: str) -> list[tuple[int, int]]:
    """
    Find an intensity in the effect line that a region of the advisory gives again.

    Parameters
    ----------
    text : str
        Space weather advisory in capitals.

    Returns
    -------
    list[tuple[int, int]]
        Place of each one. IWXXM has the intensity of a region only.
    """
    line = _EFFECT_LINE.search(text)
    if line is None:
        return []
    regions = set(_INTENSITY.findall(text[line.end() :].split("\nRMK")[0]))
    return [word.span() for word in _INTENSITY.finditer(text, *line.span()) if word.group() in regions]


def lost_words(tac: str, product: str, xml: str) -> list[re.Match[str]]:
    """
    List each word of a report whose value is not in its IWXXM.

    Parameters
    ----------
    tac : str
        Report text.
    product : str
        Product code.
    xml : str
        IWXXM document.

    Returns
    -------
    list[re.Match[str]]
        Words with their place in ``tac``.
    """
    if _WMO_VONA_EXAMPLE in xml:
        return []
    text = tac.upper()
    facts = Facts(xml)
    skip = [found.span() for found in _FRAME.finditer(text)]
    remarks = _REMARKS.search(text) if product in {"METAR", "SPECI"} else None
    if remarks is not None:
        skip.append((remarks.start(), len(text)))
    for phrase, becomes in _PHRASES:
        skip.extend(found.span() for found in phrase.finditer(text) if any(facts.words[word] for word in becomes))
    skip.extend(_reference_points(facts, text))
    if product == "SWXA":
        skip.extend(_repeated_intensities(text))
    skipped = bytearray(len(text))
    for start, end in skip:
        skipped[start:end] = b"\x01" * (end - start)
    once = _ONCE | _HAZARD if product in {"SIGMET", "AIRMET"} else _ONCE
    seen: Counter[str] = Counter()
    lost: list[re.Match[str]] = []
    for found in WORD_OF_TAC.finditer(text):
        if skipped[found.start()]:
            continue
        seen[found.group()] += 1
        facts.need = 1 if found.group() in once else seen[found.group()]
        if not _kept(facts, found.group()):
            lost.append(found)
    return lost


def append_lost_group_issues(*, tac: str, product_u: str, xml: str, issues: list[ConvertIssue]) -> None:
    """
    Append one warning for each part of the report that nothing accounts for.

    Parameters
    ----------
    tac : str
        Source TAC text.
    product_u : str
        Product code such as ``METAR``.
    xml : str
        IWXXM document.
    issues : list[ConvertIssue]
        Convert issues so far; the text that they quote is accounted for.

    Examples
    --------
    >>> found = []
    >>> append_lost_group_issues(
    ...     tac="TAF KJFK 1500 NOSIGG", product_u="TAF", xml="<a>KJFK</a><b>1500</b>", issues=found
    ... )
    >>> found[0].code, found[0].start, found[0].end
    ('TAC_GROUP_NOT_CONVERTED', 14, 20)
    """
    spoken = [issue for issue in issues if issue.code != "PARTIAL_DECODE"]
    spans = [(issue.start, issue.end) for issue in spoken if issue.start is not None and issue.end is not None]
    quoted = {
        word
        for issue in spoken
        for text in _QUOTED.findall(issue.message)
        for word in WORD_OF_TAC.findall(text.upper())
    }
    runs: list[list[int]] = []
    for found in lost_words(tac, product_u, xml):
        start, end = found.span()
        if found.group() in quoted or any(first <= start < last for first, last in spans):
            continue
        if runs and PART_OF_WORD.search(tac[runs[-1][1] : start].upper()) is None:
            runs[-1][1] = end
        else:
            runs.append([start, end])
    for start, end in runs:
        issues.append(
            ConvertIssue(
                severity="warning",
                code="TAC_GROUP_NOT_CONVERTED",
                message=f'{product_u} text "{" ".join(tac[start:end].split())}" is not in the IWXXM.',
                location="report text",
                start=start,
                end=end,
            )
        )
