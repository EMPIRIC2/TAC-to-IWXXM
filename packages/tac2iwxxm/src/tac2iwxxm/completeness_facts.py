"""Values that an IWXXM document holds, and where to find the value of each TAC group.

[Corpus: product §F6] [Corpus: domain]
"""

from __future__ import annotations

import html
import re
from collections import Counter
from collections.abc import Callable

_TEXT = re.compile(r">([^<>]*[^<>\s][^<>]*)<")
_ATTRIBUTE = re.compile(r' (?=\w)(?!xmlns|gml:id|srs|axisLabels|codeSpace|uom|xsi:|translat)([\w:]+)="([^"]*)"')
_NATIONAL = re.compile(r"<iwxxm-(?:us|ca):(\w+)")
_STAMP = re.compile(r"\d{4}-\d{2}-(\d{2})T(\d{2}):(\d{2}):\d{2}Z?")
_NUMBER = re.compile(r"(?<![\w.])-?\d+(?:\.\d+)?(?![\w.])")
PART_OF_WORD = re.compile(r"[A-Z0-9]+")
# A whole number of miles belongs to the fraction after it, "MOV W-NW" is one direction and
# "2100-0300Z" is one period, also with no Z after VALID.
WORD_OF_TAC = re.compile(
    r"\d{4}-\d{4}Z\b|(?<=\bVALID\s)\d{4}-\d{4}\b|\d{1,2}\s\d/\d{1,2}SM\b|(?<=\bMOV\s)[NSEW]{1,3}-[NSEW]{1,3}\b|[^\s=.,;:()\-]+"
)


class Facts:
    """
    Values that an IWXXM document holds.

    Parameters
    ----------
    xml : str
        IWXXM document.

    Examples
    --------
    >>> facts = Facts('<a href="http://codes.wmo.int/306/4678/+SHRA"><b>1500</b><c>2023-06-10T12:00:00Z</c></a>')
    >>> facts.has_number(1500), facts.has_time("1012", "00"), facts.has_text("+SHRA")
    (True, True, True)
    """

    def __init__(self, xml: str) -> None:
        """
        Collect the values.

        Parameters
        ----------
        xml : str
            IWXXM document.
        """
        texts = _TEXT.findall(xml)
        for name, value in _ATTRIBUTE.findall(xml):
            if value.startswith("http"):
                texts.append(value.rsplit("/", 1)[-1])
            else:
                texts += (value, f"{name}_{value}")
        texts.extend(_NATIONAL.findall(xml))
        text = html.unescape("\n".join(texts)).upper()
        self.words = Counter(WORD_OF_TAC.findall(text))
        for token, count in list(self.words.items()):
            if not token.isalnum():
                for word in PART_OF_WORD.findall(token):
                    self.words[word] += count
        self.times = Counter(day + hour + minute for day, hour, minute in _STAMP.findall(text))
        self.numbers = Counter(float(number) for number in _NUMBER.findall(_STAMP.sub(" ", text)))
        self.need = 1
        self._taken: Counter[str] = Counter()

    def take_text(self, word: str) -> bool:
        """
        Use up one place of a word that different groups share, such as ``BKN`` or ``CB``.

        Parameters
        ----------
        word : str
            Word in capitals.

        Returns
        -------
        bool
            True when the document still has one.
        """
        self._taken[word] += 1
        return self._taken[word] <= self.words[word]

    def has_text(self, *words: str) -> bool:
        """
        Return whether the document holds one of some words.

        Parameters
        ----------
        *words : str
            Words in capitals.

        Returns
        -------
        bool
            True when it does, as many times as the TAC gives the group.
        """
        return sum(self.words[word] for word in words) >= self.need

    def has_number(self, *values: float, tolerance: float = 0.0) -> bool:
        """
        Return whether the document holds a number.

        Parameters
        ----------
        *values : float
            The number in each unit that a writer can use.
        tolerance : float, optional
            Largest difference, for a value that the writer rounds.

        Returns
        -------
        bool
            True when it does, as many times as the TAC gives the group.
        """
        if not tolerance:
            return sum(self.numbers[value] for value in {*values}) >= self.need
        return self._count_near(values, tolerance) >= self.need

    def _count_near(self, values: tuple[float, ...], tolerance: float) -> int:
        """
        Count the numbers of the document that are near one of some values.

        Parameters
        ----------
        values : tuple[float, ...]
            Values to look for.
        tolerance : float
            Largest difference.

        Returns
        -------
        int
            How many there are.
        """
        return sum(
            count for number, count in self.numbers.items() if any(abs(number - value) <= tolerance for value in values)
        )

    def has_time(self, day_hour: str, minute: str) -> bool:
        """
        Return whether the document holds a time.

        Parameters
        ----------
        day_hour : str
            Day and hour, or the hour when the TAC gives no day. Hour 24 is hour 0 of the next day.
        minute : str
            Minute.

        Returns
        -------
        bool
            True when it does.
        """
        if day_hour + minute in self.times:
            return True
        clock = day_hour[-2:].replace("24", "00") + minute
        return (len(day_hour) == 2 or day_hour.endswith("24")) and any(time[2:] == clock for time in self.times)


_METRES = {"FT": 0.3048, "KM": 1000.0, "SM": 1609.344, "NM": 1852.0}
COMPASS = {
    name: index * 22.5
    for index, name in enumerate(
        ("N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW")
    )
}


def _position(facts: Facts, side: str, digits: str) -> bool:
    """
    Look for a latitude or a longitude in decimal degrees.

    Parameters
    ----------
    facts : Facts
        Values of the document.
    side : str
        ``N``, ``S``, ``E`` or ``W``.
    digits : str
        Degrees, with minutes and seconds when the TAC gives them.

    Returns
    -------
    bool
        True when the document holds it. One place can close a shape or be shared, so one is enough.
    """
    width = 2 if side in "NS" else 3
    parts = (digits[:width], digits[width : width + 2], digits[width + 2 :])
    degrees = sum(int(part or 0) / 60**index for index, part in enumerate(parts))
    # W180 and E180 are one line.
    wanted = {180, -180} if degrees == 180 else {-degrees if side in "SW" else degrees}
    return any(holds_angle(facts, value) for value in wanted)


def holds_angle(facts: Facts, degrees: float) -> bool:
    """
    Return whether the document holds an angle to two decimal places.

    Parameters
    ----------
    facts : Facts
        Values of the document.
    degrees : float
        Latitude or longitude.

    Returns
    -------
    bool
        True when it does.
    """
    return any(abs(number - degrees) <= 0.0051 for number in facts.numbers)


def _numbers(facts: Facts, match: re.Match[str]) -> bool:
    """
    Look for each number that a group gives.

    Parameters
    ----------
    facts : Facts
        Values of the document.
    match : re.Match[str]
        Match of the group.

    Returns
    -------
    bool
        True when the document holds each of them. ``M`` is minus.
    """
    return all(facts.has_number(float(value.replace("M", "-"))) for value in match.groups() if value and value != "//")


def _length(facts: Facts, match: re.Match[str]) -> bool:
    """
    Look for a height or a distance with its unit.

    Parameters
    ----------
    facts : Facts
        Values of the document.
    match : re.Match[str]
        Match of the group.

    Returns
    -------
    bool
        True when the document holds each number in the same unit or in metres.
    """
    *values, unit = match.groups()
    metres = _METRES.get(unit, 1.0)
    return all(
        facts.has_number(float(value), -float(value)) or facts.has_number(float(value) * metres, tolerance=0.6)
        for value in values
        if value
    )


def _pressure(facts: Facts, match: re.Match[str]) -> bool:
    """
    Look for an altimeter setting in inches of mercury.

    Parameters
    ----------
    facts : Facts
        Values of the document.
    match : re.Match[str]
        Match of the group.

    Returns
    -------
    bool
        True when the document holds it in inches or in hectopascals.
    """
    inches = int(match[1]) / 100
    return facts.has_number(inches) or facts.has_number(inches * 33.8639, tolerance=0.6)


def _visibility_miles(facts: Facts, match: re.Match[str]) -> bool:
    """
    Look for a visibility in statute miles.

    Parameters
    ----------
    facts : Facts
        Values of the document.
    match : re.Match[str]
        Match of the group.

    Returns
    -------
    bool
        True when the document holds it in miles, feet or metres.
    """
    miles = float(match[1] or 0) + (float(match[2]) / float(match[3]) if match[2] else 0)
    metres = (miles * _METRES["SM"], 10000.0) if miles >= 6 else (miles * _METRES["SM"],)
    # A national writer can keep the miles in one forecast and use metres in the next.
    in_miles = facts.numbers[miles] + facts.numbers[miles * 5280]
    return in_miles >= facts.need or facts.has_number(*metres, *([miles] if in_miles else []), tolerance=50)


def _runway_range(facts: Facts, match: re.Match[str]) -> bool:
    """
    Look for the runway, the visual range and its tendency.

    Parameters
    ----------
    facts : Facts
        Values of the document.
    match : re.Match[str]
        Match of the group.

    Returns
    -------
    bool
        True when the document holds each of them.
    """
    metres = _METRES["FT"] if match[4] else 1.0
    ranges = all(facts.has_number(float(value) * metres, tolerance=0.6) for value in match.group(2, 3) if value)
    tendency = {"U": "UPWARD", "D": "DOWNWARD", "N": "NO_CHANGE"}.get(match[5])
    return ranges and facts.words[match[1]] > 0 and (tendency is None or facts.words[tendency] > 0)


def _low_level_shear(facts: Facts, match: re.Match[str]) -> bool:
    """
    Look for the height, the direction and the speed of a low-level wind shear group.

    Parameters
    ----------
    facts : Facts
        Values of the document.
    match : re.Match[str]
        Match of the group.

    Returns
    -------
    bool
        True when the document holds each of them.
    """
    height, direction, speed = match.groups()
    return facts.has_number(float(height) * 100, float(height)) and all(
        facts.has_number(float(value)) for value in (direction, speed)
    )


def _sea(facts: Facts, match: re.Match[str]) -> bool:
    """
    Look for the temperature of the sea and its state or the height of the waves.

    Parameters
    ----------
    facts : Facts
        Values of the document.
    match : re.Match[str]
        Match of the group.

    Returns
    -------
    bool
        True when the document holds each of them.
    """
    temperature, state, height = match.groups()
    return (
        (temperature is None or facts.has_number(float(temperature.replace("M", "-"))))
        and (state is None or facts.has_text(state))
        and (height is None or facts.has_number(int(height) / 10))
    )


def holds_direction(facts: Facts, word: str) -> bool:
    """
    Look for a compass point, or the middle of two.

    Parameters
    ----------
    facts : Facts
        Values of the document.
    word : str
        Such as ``NW`` or ``W-NW``.

    Returns
    -------
    bool
        True when the document holds it as text or in degrees. North is 0 or 360.
    """
    degrees = [COMPASS.get(point, 999.0) for point in word.split("-")]
    middle = sum(degrees) / len(degrees)
    return facts.numbers[middle] + facts.numbers[middle or 360.0] + facts.words[word] >= facts.need


def _cloud(facts: Facts, match: re.Match[str]) -> bool:
    """
    Look for the amount, the height and the type of a cloud layer.

    Parameters
    ----------
    facts : Facts
        Values of the document.
    match : re.Match[str]
        Match of the group.

    Returns
    -------
    bool
        True when the document holds each part that was observed.
    """
    amount, height, kind = match.groups()
    # Take both, so that the next group does not find the place of this one.
    parts = [facts.take_text(word) for word in (amount, kind) if word]
    return all(parts) and (height is None or facts.has_number(float(height) * 100))


def _period(facts: Facts, match: re.Match[str]) -> bool:
    """
    Look for the start and the end of a period.

    Parameters
    ----------
    facts : Facts
        Values of the document.
    match : re.Match[str]
        Match of the group.

    Returns
    -------
    bool
        True when the document holds both, read as day and hour or as hour and minute.
    """
    ends = match.group(1, 2)
    return all(facts.has_time(end, "00") for end in ends) or all(facts.has_time(end[:2], end[2:]) for end in ends)


TEMPORARY = "TEMPORARY_FLUCTUATIONS"
_Rule = Callable[[Facts, re.Match[str]], bool]
_GROUPS: tuple[tuple[str, _Rule], ...] = (
    (r"(?:VRB|///|(\d{3}))P?(\d{2,3}|//)(?:GP?(\d{2,3}))?(?:KT|MPS|KMH)", _numbers),
    (r"(\d{3})V(\d{3})", _numbers),
    (r"(\d{3})/(\d{2,3})KT", _numbers),
    (r"(\d{4})(\d{2})Z?", lambda facts, m: facts.has_time(m[1], m[2])),
    (r"(?:\d{6})?(\d{2})/(\d{2})(\d{2})Z?", lambda facts, m: facts.has_time(m[1] + m[2], m[3])),
    (r"(\d{2})(\d{2})Z", lambda facts, m: facts.has_time(m[1], m[2])),
    (r"(\d{4})(\d{2})/(\d{4})(\d{2})", lambda facts, m: facts.has_time(m[1], m[2]) and facts.has_time(m[3], m[4])),
    (r"(\d{4})/(\d{4})", _period),
    (r"(\d{2})(\d{2})-(\d{2})(\d{2})Z?", lambda facts, m: facts.has_time(m[1], m[2]) and facts.has_time(m[3], m[4])),
    (r"FM(\d{4})(\d{2})", lambda facts, m: facts.has_time(m[1], m[2])),
    (r"(?:FM|TL|AT)(\d{2})(\d{2})", lambda facts, m: facts.has_time(m[1], m[2])),
    (
        r"T[XN](M?\d{2})/(\d{4})Z",
        lambda facts, m: facts.has_number(float(m[1].replace("M", "-"))) and facts.has_time(m[2], "00"),
    ),
    (r"(M?\d{2}|//)/(M?\d{2}|//)?", _numbers),
    (r"9999(?:NDV)?", lambda facts, _: facts.has_number(10000)),
    (r"0000", lambda facts, _: facts.has_number(0, 50)),
    (r"(\d{4})(N|NE|E|SE|S|SW|W|NW)", lambda facts, m: facts.has_number(float(m[1])) and holds_direction(facts, m[2])),
    (r"(\d{4})(?:NDV)?", _numbers),
    (r"[PM]?(?:(\d{1,2})(?:\s|(?=SM)))?(?:(\d{1,2})/(\d{1,2}))?SM", _visibility_miles),
    (r"R(\d{2}[LCR]?)/[PM]?(\d{4})(?:V[PM]?(\d{4}))?(FT)?/?([UDN])?", _runway_range),
    # Solidi in place of the runway visual range are a nil value for that runway.
    (r"R(\d{2}[LCR]?)/////", lambda facts, m: facts.has_text(m[1]) and facts.words["NOTOBSERVABLE"] > 0),
    (r"R(?:WY)?(\d{2}[LCR]?)", lambda facts, m: facts.has_text(m[1])),
    (r"RE([A-Z]{2,})", lambda facts, m: facts.has_text(m[1])),
    (r"(?:(FEW|SCT|BKN|OVC)|VV|///)(?:(\d{3})|///)(?:///|(CB|TCU))?", _cloud),
    (r"Q(\d{4})", _numbers),
    (r"A(\d{4})", _pressure),
    (r"W(?://|(M?\d{2}))/(?:S/|S(\d)|H//?/?|H(\d{1,3}))", _sea),
    (r"([NS])(\d{2,6})", lambda facts, m: _position(facts, m[1], m[2])),
    (r"([EW])(\d{2,7})", lambda facts, m: _position(facts, m[1], m[2])),
    (r"(?:SFC/)?FL(\d{3})(?:/(?:FL)?(\d{3}))?", _numbers),
    (r"(?:SFC/)?(\d{1,5})(?:/(\d{1,5}))?(FT|KM|M|NM)", _length),
    (r"(\d{1,3})(?:KT|KMH|MPS)", _numbers),
    (r"(\d{3,4})HPA", _numbers),
    (r"WS(\d{3})/(\d{3})(\d{2,3})(?:KT|MPS)", _low_level_shear),
    (r"PROB(\d{2})", lambda facts, m: facts.has_text(f"PROBABILITY_{m[1]}", f"PROBABILITY_{m[1]}_{TEMPORARY}")),
    # A group of slashes was not observed, so it has no value to lose.
    (r"[A-Z]?/{2,}(?:KT|MPS|SM|HPA)?|RE//", lambda _facts, _match: True),
)
GROUP_RULES = tuple((re.compile(pattern), rule) for pattern, rule in _GROUPS)
# Every other group has a digit or a solidus, so a word without one is tried against these only.
LETTER_RULES = tuple(
    (pattern, rule) for pattern, rule in GROUP_RULES if pattern.fullmatch("SM") or pattern.fullmatch("RESHRA")
)
HAS_DIGIT_OR_SOLIDUS = re.compile(r"[\d/]")
