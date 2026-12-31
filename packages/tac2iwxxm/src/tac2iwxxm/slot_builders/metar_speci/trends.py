"""Read the trend forecasts."""

from __future__ import annotations

import re
from typing import Any

from tac2iwxxm.slot_builders.metar_speci.clouds import read_sky
from tac2iwxxm.slot_builders.metar_speci.observation_time import observation_stamp
from tac2iwxxm.slot_builders.metar_speci.patterns import CAVOK, TREND_GROUP, WIND
from tac2iwxxm.slot_builders.metar_speci.report_text import note_unread
from tac2iwxxm.slot_builders.metar_speci.visibility import read_prevailing_visibility
from tac2iwxxm.slot_builders.metar_speci.weather import read_weather
from tac2iwxxm.slot_builders.metar_speci.wind import read_wind
from tac2iwxxm.unread_text import TacReader

_NSW = re.compile(r"\bNSW\b")
_TREND_TIME = re.compile(r"\b(?P<which>FM|TL|AT)(?P<hhmm>\d{4})\b")


def _read_trend_time(ir: dict[str, Any], reader: TacReader, trend: dict[str, Any]) -> None:
    """
    Read ``FM``, ``TL`` or ``AT``. ``FM`` and ``TL`` together give a period.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed header.
    reader : TacReader
        Text of one trend.
    trend : dict[str, Any]
        Trend that receives the time.
    """
    times: dict[str, str] = {}
    for match in _TREND_TIME.finditer(reader.text):
        if match.group("which") not in times:
            times[match.group("which")] = observation_stamp(ir, hhmm=match.group("hhmm"))
            reader.mark(*match.span())
    if "TL" in times:
        trend["time_indicator"] = "FROM_UNTIL" if "FM" in times else "UNTIL"
        trend["phenomenon_begin"] = times.get("FM") or observation_stamp(ir)
        trend["phenomenon_end"] = times["TL"]
    elif times:
        trend["time_indicator"] = "AT" if "AT" in times else "FROM"
        trend["phenomenon_at"] = times.get("AT") or times["FM"]


def _parse_trend_group(ir: dict[str, Any], kind: str, body: str | TacReader) -> dict[str, Any]:
    """
    Read one trend.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed header.
    kind : str
        ``BECMG``, ``TEMPO`` or ``NOSIG``.
    body : str | TacReader
        Text after ``kind``.

    Returns
    -------
    dict[str, Any]
        Trend fields.
    """
    if kind == "NOSIG":
        return {"change_indicator": "NOSIG", "nil_nosig": True}
    reader = TacReader(body) if isinstance(body, str) else body
    trend: dict[str, Any] = {"change_indicator": "BECOMING" if kind == "BECMG" else "TEMPORARY_FLUCTUATIONS"}
    _read_trend_time(ir, reader, trend)
    wind = WIND.search(reader.text)
    if wind is not None and wind.group("dir").isdigit() and wind.group("spd").isdigit():
        # The schema of a trend has no variable direction and no nil, so such a wind stays unread.
        read_wind(reader, trend)
    if reader.take(CAVOK) is not None:
        trend["cavok"] = True
        return trend
    read_prevailing_visibility(reader, trend)
    weather = read_weather(reader)
    if weather:
        trend["weather"] = weather
    elif reader.take(_NSW) is not None:
        trend["weather_nsw"] = True
    sky = read_sky(reader)
    trend["cloud_nsc"] = sky.pop("nsc", False)
    trend.update(sky)
    return trend


def _tempo_summary(trends: list[dict[str, Any]]) -> dict[str, Any] | None:
    """
    Return the first ``TEMPO`` in the short form that older callers use.

    Parameters
    ----------
    trends : list[dict[str, Any]]
        Trends in text order.

    Returns
    -------
    dict[str, Any] | None
        Visibility and ``NSW`` of the first ``TEMPO``, or ``None``.
    """
    for trend in trends:
        if trend["change_indicator"] == "TEMPORARY_FLUCTUATIONS":
            kept = {key: trend[key] for key in ("visibility_m", "weather_nsw") if trend.get(key) is not None}
            return {"change_indicator": "TEMPORARY_FLUCTUATIONS", **kept}
    return None


def parse_trends(ir: dict[str, Any], text: str) -> None:
    """
    Read every trend of the report.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed report that receives the trends.
    text : str
        Text from the first trend.
    """
    trends: list[dict[str, Any]] = []
    for group in TREND_GROUP.finditer(text):
        kind = group.group("kind")
        if kind.startswith(("INTER", "PROB")):
            note_unread(ir, group.group())
            continue
        if kind == "NOISG":
            ir["nosig_typo_alias"] = True
            kind = "NOSIG"
        reader = TacReader(group.group("body"))
        trends.append(_parse_trend_group(ir, kind, reader))
        note_unread(ir, reader)
    if not trends:
        return
    ir["trend_forecasts"] = trends
    tempo = _tempo_summary(trends)
    if tempo is not None:
        ir["tempo_trend"] = tempo
    if any(trend.get("nil_nosig") for trend in trends):
        ir["nosig"] = True


__all__ = ["parse_trends"]
