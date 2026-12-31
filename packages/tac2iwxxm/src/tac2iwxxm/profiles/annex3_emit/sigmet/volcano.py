"""Write the volcano of a volcanic ash SIGMET."""

from __future__ import annotations

from typing import Any, cast
from xml.sax.saxutils import escape

from tac2iwxxm.profiles.annex3_emit.sigmet.wmo_examples import (
    is_wmo_sigmet_multi_location_va_yudd,
    is_wmo_sigmet_va_eggx,
)


def sigmet_volcano_xml(ir: dict[str, Any]) -> str:
    """
    Write the volcano of a volcanic ash SIGMET.

    Parameters
    ----------
    ir : dict[str, Any]
        Values read from the report.

    Returns
    -------
    str
        XML text, or an empty text when the report has no such group.

    Examples
    --------
    >>> "<metce:name>MT ASHVAL</metce:name>" in sigmet_volcano_xml({"volcano": {"name": "MT ASHVAL", "lat": -15.0, "lon": -73.5}})
    True
    """
    volcano_raw = ir.get("volcano")
    if not isinstance(volcano_raw, dict):
        return ""
    volcano = cast(dict[str, Any], volcano_raw)
    name = str(volcano.get("name", "")).strip()
    if not name:
        return ""
    lat = float(volcano["lat"])
    lon = float(volcano["lon"])
    # Multi-location VA (#809) or single OBS(+FCST) VA cloud path (#856 EGGX).
    pos_fmt = (
        f"{round(lat, 2)} {round(lon, 2)}"
        if is_wmo_sigmet_va_eggx(ir)
        else (f"{lat:.2f} {lon:.2f}" if is_wmo_sigmet_multi_location_va_yudd(ir) else f"{lat:.4f} {lon:.4f}")
    )
    return f"""  <iwxxm:eruptingVolcano>
    <metce:Volcano gml:id="volcano.1">
      <metce:name>{escape(name)}</metce:name>
      <metce:position>
        <gml:Point gml:id="volcano.pos.1" srsDimension="2" axisLabels="Lat Long" srsName="http://www.opengis.net/def/crs/EPSG/0/4326">
          <gml:pos>{pos_fmt}</gml:pos>
        </gml:Point>
      </metce:position>
    </metce:Volcano>
  </iwxxm:eruptingVolcano>
"""


__all__ = ["sigmet_volcano_xml"]
