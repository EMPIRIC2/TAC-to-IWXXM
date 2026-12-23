"""Split part body (exec'd into package namespace) — limits, times and forecast positions."""

from __future__ import annotations


def _vertical_limits_xml(ir: dict[str, Any]) -> str:
    """
    Vertical limits of an area as AIXM elements.

    Parameters
    ----------
    ir : dict[str, Any]
        Area with its limits, as flight levels, feet or metres.

    Returns
    -------
    str
        Limit elements, or ``""`` when no upper limit is known.
    """

    def _limit(name: str, value: object, uom: str) -> str:
        """
        One limit and its reference.

        Parameters
        ----------
        name : str
            ``upperLimit`` or ``lowerLimit``.
        value : object
            Number.
        uom : str
            ``FL``, ``FT`` or ``M``.

        Returns
        -------
        str
            Two elements.
        """
        reference = "STD" if uom == "FL" else "MSL"
        return f"""
              <aixm:{name} uom="{uom}">{value}</aixm:{name}>
              <aixm:{name}Reference>{reference}</aixm:{name}Reference>"""

    if ir.get("upper_ft") is not None:
        limits = _limit("upperLimit", ir["upper_ft"], str(ir["upper_unit"]))
    else:
        upper_fl = ir["upper_fl"] if ir.get("upper_fl") is not None else ir.get("top_fl")
        if upper_fl is None:
            return ""
        limits = _limit("upperLimit", int(upper_fl), "FL")
    surface = ir.get("lower_surface")
    if surface in {"SFC", "GND"}:
        return f"""{limits}
              <aixm:lowerLimit>GND</aixm:lowerLimit>
              <aixm:lowerLimitReference>SFC</aixm:lowerLimitReference>"""
    if surface == "FRZLVL":
        inline_lo = ir.get("inline_frzlvl_lo")
        return limits if inline_lo is None else limits + _limit("lowerLimit", int(inline_lo), "FL")
    if ir.get("lower_ft") is not None:
        return limits + _limit("lowerLimit", ir["lower_ft"], str(ir.get("lower_unit", "FT")).upper())
    if ir.get("lower_fl") is not None:
        return limits + _limit("lowerLimit", int(ir["lower_fl"]), "FL")
    if ir.get("top_qualifier") == "ABV":
        # WMO Guidance / airmet-A6-1a-TS: TOP ABV → maximumLimit nil unknown.
        return f"""{limits}
              <aixm:maximumLimit xsi:nil="true" nilReason="unknown"/>"""
    if ir.get("top_qualifier") == "BLW":
        return f"""{limits}
              <aixm:minimumLimit xsi:nil="true" nilReason="unknown"/>"""
    return limits


def _near_validity_start(begin: str, hhmm: str, *, after: bool = False) -> str:
    """
    Date and time for a TAC time that has no day.

    Parameters
    ----------
    begin : str
        Start of validity as an ISO 8601 time.
    hhmm : str
        Hour and minute from the TAC.
    after : bool, optional
        True for a forecast position, which is never before the start of validity.

    Returns
    -------
    str
        The time nearest to ``begin``, or the first one after it.

    Examples
    --------
    >>> _near_validity_start("2026-01-01T00:10:00Z", "2350")
    '2025-12-31T23:50:00Z'
    >>> _near_validity_start("2026-01-01T22:00:00Z", "0200", after=True)
    '2026-01-02T02:00:00Z'
    """
    start = datetime.strptime(begin, "%Y-%m-%dT%H:%M:%SZ")
    minutes = int(hhmm[:2]) * 60 + int(hhmm[2:4]) - start.hour * 60 - start.minute
    minutes = minutes % 1440 if after else (minutes + 720) % 1440 - 720
    return (start + timedelta(minutes=minutes)).strftime("%Y-%m-%dT%H:%M:%SZ")


def _sigmet_forecast_position_xml(ir: dict[str, Any], *, fir: str, begin: str) -> str:
    """
    Forecast position of an area at the time given by ``FCST AT``.

    Parameters
    ----------
    ir : dict[str, Any]
        Hazard intermediate representation.
    fir : str
        Region indicator, used in the identifiers.
    begin : str
        Start of validity.

    Returns
    -------
    str
        ``forecastPositionAnalysis`` element, or ``""``.
    """
    forecast_raw = ir.get("forecast_position")
    if not isinstance(forecast_raw, dict):
        return ""
    forecast = cast(dict[str, Any], forecast_raw)
    geometry = _sigmet_geometry_xml(forecast, fir=fir, gid=f"{fir.lower()}.fcst")
    return f"""
      <iwxxm:forecastPositionAnalysis>
        <iwxxm:SIGMETPositionCollection gml:id="fcst.{fir.lower()}">
          <iwxxm:phenomenonTime>
            <gml:TimeInstant gml:id="t.fcst.{fir.lower()}">
              <gml:timePosition>{_near_validity_start(begin, str(forecast["hhmm"]), after=True)}</gml:timePosition>
            </gml:TimeInstant>
          </iwxxm:phenomenonTime>
          <iwxxm:member>
            <iwxxm:SIGMETPosition gml:id="pos.{fir.lower()}">{geometry}
            </iwxxm:SIGMETPosition>
          </iwxxm:member>
        </iwxxm:SIGMETPositionCollection>
      </iwxxm:forecastPositionAnalysis>"""


def _sigmet_moved_to_fir_xml(ir: dict[str, Any]) -> str:
    """
    Region that the volcanic ash moved to, for a cancellation.

    Parameters
    ----------
    ir : dict[str, Any]
        Hazard intermediate representation.

    Returns
    -------
    str
        ``volcanicAshMovedToFIR`` element, or ``""``.
    """
    fir = ir.get("va_moved_to_fir")
    if not fir:
        return ""
    slug = escape(str(fir))
    return f"""  <iwxxm:volcanicAshMovedToFIR>
    <aixm:Airspace gml:id="as.moved.{slug.lower()}">
      <aixm:timeSlice>
        <aixm:AirspaceTimeSlice gml:id="as.moved.ts.{slug.lower()}">
          <gml:validTime/>
          <aixm:interpretation>SNAPSHOT</aixm:interpretation>
          <aixm:type>FIR</aixm:type>
          <aixm:designator>{slug}</aixm:designator>
        </aixm:AirspaceTimeSlice>
      </aixm:timeSlice>
    </aixm:Airspace>
  </iwxxm:volcanicAshMovedToFIR>
"""


def _wmo_va_eggx_geometry(geometry: dict[str, Any], *, reverse: bool = False) -> dict[str, Any]:
    """
    Polygon written with two decimals, as in the WMO VA-EGGX example.

    Parameters
    ----------
    geometry : dict[str, Any]
        Polygon read from the TAC.
    reverse : bool, optional
        True to go round the ring in the other direction, as the example does for the observed area.

    Returns
    -------
    dict[str, Any]
        The same polygon.

    Examples
    --------
    >>> _wmo_va_eggx_geometry({"kind": "polygon", "pos_list": "60.0000 -11.8333 59.0000 -13.0000"})
    {'kind': 'polygon', 'pos_list': '60.0 -11.83 59.0 -13.0'}
    """
    if geometry.get("kind") != "polygon":
        return geometry
    numbers = [round(float(token), 2) for token in str(geometry["pos_list"]).split()]
    points = list(zip(numbers[::2], numbers[1::2], strict=True))
    if reverse:
        points.reverse()
    return {"kind": "polygon", "pos_list": " ".join(f"{lat} {lon}" for lat, lon in points)}


def _sequence_number(ir: dict[str, Any], key: str) -> str:
    """
    Sequence number as in the TAC, with its series letter.

    Parameters
    ----------
    ir : dict[str, Any]
        Hazard intermediate representation.
    key : str
        ``sequence`` or ``cancelled_sequence``.

    Returns
    -------
    str
        Text such as ``5``, ``A3`` or ``XRAY 1``.

    Examples
    --------
    >>> _sequence_number({"sequence": 3, "sequence_label": "A3"}, "sequence")
    'A3'
    >>> _sequence_number({"sequence": 2, "sequence_label": "02"}, "sequence")
    '2'
    """
    label = str(ir.get(f"{key}_label", ""))
    return str(int(ir[key])) if label.isdigit() or not label else escape(label)
