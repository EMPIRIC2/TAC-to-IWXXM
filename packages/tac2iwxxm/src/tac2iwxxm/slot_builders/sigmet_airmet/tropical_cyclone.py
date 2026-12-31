"""Read the tropical cyclone of a SIGMET."""

from __future__ import annotations

import re
from typing import Any

from tac2iwxxm.slot_builders.sigmet_airmet.patterns import TC_PSN, WI_BLOCK, WI_RADIUS
from tac2iwxxm.slot_builders.sigmet_airmet.points import point_lat_lon
from tac2iwxxm.unread_text import TacReader

_TC_NAME = re.compile(r"\bTC\s+(?!(?:PSN|CENT(?:RE|ER)|CB|OBS|FCST)\b)(?P<name>[A-Z][A-Z0-9-]*)\b", re.IGNORECASE)


# A cyclone with no name: ``OF TC CENTRE N1725 E13700``.
_TC_CENTRE_ONLY = re.compile(r"\bOF\s+(?=TC\s+CENT(?:RE|ER)\s+[NS]\d)", re.IGNORECASE)


def read_tropical_cyclone(area: dict[str, Any], reader: TacReader) -> None:
    """
    Read the name, the centre and the radius of a tropical cyclone.

    Parameters
    ----------
    area : dict[str, Any]
        Area being filled.
    reader : TacReader
        Body text of the area.
    """
    name = reader.take(_TC_NAME)
    centre_only = reader.take(_TC_CENTRE_ONLY) is not None
    if name is None and not centre_only:
        return
    if name is not None:
        area["tropical_cyclone_name"] = name.group("name").title()
    position = TC_PSN.search(reader.text)
    circle = WI_RADIUS.search(reader.text)
    block = WI_BLOCK.search(reader.text)
    # A point inside WI is part of the area, not the centre.
    if position is None or (block is not None and position.start() > block.start()):
        return
    lat, lon = point_lat_lon(position)
    reader.mark(*position.span())
    area["tropical_cyclone_position"] = {"lat": lat, "lon": lon}
    if circle is not None and circle.group("lat_deg") is None and circle.group("unit").upper() == "NM":
        reader.mark(*circle.span())
        area["geometry"] = {"kind": "circle", "lat": lat, "lon": lon, "radius_nm": int(circle.group("radius"))}


__all__ = ["read_tropical_cyclone"]
