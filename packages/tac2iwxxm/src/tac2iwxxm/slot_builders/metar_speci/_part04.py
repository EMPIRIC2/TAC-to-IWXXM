"""Split part body (exec'd into package namespace)."""

from __future__ import annotations


def parse_metar_speci(tac: str, *, product: str) -> dict[str, Any]:
    """
    Parse a single METAR/SPECI TAC report into a versioned IR dict.

    Parameters
    ----------
    tac : str
        TAC text (optional AHL line ignored; first METAR/SPECI…= used).

    product : str
        Expected ``METAR`` or ``SPECI``.

    Returns
    -------
    dict[str, Any]
        Intermediate representation for annex3 / iwxxm_us XML emission and M-field.

    Raises
    ------
    ValueError
        When the TAC cannot be decoded.
    """
    match, following = _find_report(fold_observation_case(tac).strip(), product.upper())
    rtype = match.group("rtype")
    if not _product_matches_rtype(product, rtype):
        raise ValueError(f"product mismatch: expected {product}, found {rtype}")
    body, marker, remarks = match.group("body").partition(_remark_marker(match.group("body")))
    observation = _TREND_GROUP.search(body)
    split = len(body) if observation is None else observation.start()
    reader, trends = TacReader(body[:split]), body[split:]
    corrected = reader.take(_COR_AFTER_TIME) is not None or match.group("cor_pre") is not None

    ddhhmm = match.group("ddhhmm")
    ir: dict[str, Any] = {
        "station": match.group("station"),
        "report_type": rtype,
        "day": int(ddhhmm[0:2]),
        "hour": int(ddhhmm[2:4]),
        "minute": int(ddhhmm[4:6]),
        "nil": reader.take(_NIL) is not None,
        "correction": corrected,
        "auto": "AUTO" in body.split() or rtype == "LWIS",
        # National report variant for CA_ECCC emit - see catalog.yaml metar_family_variants.
        "ca_iwxxm_root": rtype,
    }
    if rtype == "LWIS":
        ir["ca_minimal_observation"] = True
    if ir["nil"]:
        _note_unread(ir, trends)
    else:
        reader.take(_AUTO)
        _parse_observation(ir, reader, trends=trends, remarks=remarks)
        if rtype != "LWIS":
            _parse_trends(ir, trends)
        else:
            _note_unread(ir, trends)
        if marker:
            _parse_report_remarks(ir, remarks)
        if rtype == "SAWR":
            ir["ca_observing_system_href"] = (
                "https://dd.weather.gc.ca/today/aviation/iwxxm/code-ca/ObservingSystemType/SAWR"
            )
    _note_unread(ir, reader)
    _note_unread(ir, following)
    return ir


def _find_report(text: str, product: str) -> tuple[re.Match[str], str]:
    """
    Find the first report and split it from the text that follows it.

    Parameters
    ----------
    text : str
        TAC text in capitals.
    product : str
        Expected ``METAR`` or ``SPECI``. A report with no keyword gets this one.

    Returns
    -------
    tuple[re.Match[str], str]
        The header and body of the report, and the text after it.

    Raises
    ------
    ValueError
        When there is no report.
    """
    found = _REPORT_START.search(text)
    if found is None and product in {"METAR", "SPECI"} and _BARE_OBS.match(text):
        # Does not silent-swap when an explicit opposite keyword is present (F20).
        text = f"{product} {text}"
        found = _REPORT_START.search(text)
    if found is None:
        raise ValueError("no METAR/SPECI report found in TAC")
    end = _REPORT_END.search(text, found.end())
    stop = len(text) if end is None else end.start()
    match = _REPORT.match(" ".join(text[found.start() : stop].split()))
    if match is None:
        raise ValueError(f"unable to parse METAR/SPECI report: {text[found.start() : stop]!r}")
    return match, text[stop:]


def _remark_marker(body: str) -> str:
    """
    Return the word that starts the remarks.

    Parameters
    ----------
    body : str
        Text after the report header.

    Returns
    -------
    str
        ``RMK`` or ``RMKS`` as written, or text that no report holds.
    """
    marker = _RMK.search(body)
    return marker.group() if marker is not None else READ


def _parse_report_remarks(ir: dict[str, Any], remarks: str) -> None:
    """
    Read the remarks, which only the national profiles write.

    Parameters
    ----------
    ir : dict[str, Any]
        Parsed report that receives the remarks.
    remarks : str
        Text after ``RMK``.
    """
    if ir.get("ca_minimal_observation"):
        ir["remarks_present"] = True
        ir["remarks_text"] = remarks.strip()
        ir["remarks_free_text"] = _remarks_free_text(remarks)
    else:
        _parse_remarks(remarks, ir)
    _parse_ca_remarks(remarks, ir)
    leftover = str(ir.get("remarks_free_text") or "")
    if ir.get("density_altitude_ft") is not None or ir.get("density_altitude_missing"):
        leftover = _CA_DENSITY_ALT_MISG.sub(" ", _CA_DENSITY_ALT.sub(" ", leftover))
    if ir.get("ca_icing_href"):
        leftover = _CA_ICE_REMARK.sub(" ", leftover)
    leftover = re.sub(r"\s+", " ", leftover).strip(" =")
    if leftover:
        ir["remarks_free_text"] = leftover
    else:
        ir.pop("remarks_free_text", None)
