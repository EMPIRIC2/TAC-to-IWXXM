"""Split part body (exec'd into package namespace)."""

from __future__ import annotations


def _unglue_sigmet_ahl(text: str) -> str:
    """
    Insert a newline before an AHL glued onto the previous token.

    Parameters
    ----------
    text : str
        Bulletin body after the first heading.

    Returns
    -------
    str
        Body with glued ``…FL330.WSUS32…`` boundaries separated.
    """
    return _GLUED_SIGMET_AHL.sub("\n", text)


def _is_kept_sigmet_report(report: str) -> bool:
    """
    Return True when a candidate body is a FIR, CONVECTIVE, or domestic WS SIGMET.

    Parameters
    ----------
    report : str
        Candidate TAC report text.

    Returns
    -------
    bool
        True for multi-FIR / FIR ``SIGMET``, US ``CONVECTIVE SIGMET``, or US
        domestic non-convective ``SIGMET … VALID UNTIL`` bodies.
    """
    return bool(
        re.match(r"^(?:[A-Z]{4}\s+)+SIGMET\s+", report, re.IGNORECASE)
        or re.search(r"(?i)(?:^|\n)CONVECTIVE\s+SIGMET\s+", report)
        or re.search(
            r"(?i)(?:^|\n)SIGMET\s+(?:[A-Z]+\s+\d+|[A-Z]?\d+)\s+VALID\s+UNTIL\b",
            report,
        )
    )


def _span_overlaps_prior(start: int, last_end: int) -> bool:
    """
    Return True when a candidate span starts inside a prior exclusive-end span.

    Abutting spans (``start == last_end``) are not overlaps and must both be kept
    so consecutive SIGMET reports in one paste stay distinct.

    Parameters
    ----------
    start : int
        Candidate match start offset.

    last_end : int
        Exclusive end of the last accepted match (``-1`` before any accept).

    Returns
    -------
    bool
        True when the candidate overlaps the prior span.
    """
    return start < last_end


def _find_sigmet_reports(body_text: str) -> list[str]:
    """
    Find FIR, CONVECTIVE, and US domestic WS SIGMET report strings in a bulletin.

    Parameters
    ----------
    body_text : str
        Text after the first WMO abbreviated heading.

    Returns
    -------
    list[str]
        Ordered, non-overlapping report strings.
    """
    normalized = _unglue_sigmet_ahl(body_text)
    spans: list[tuple[int, int, str]] = [
        (match.start(), match.end(), match.group(0).strip())
        for pattern in (_TAC_SIGMET, _TAC_CONVECTIVE_SIGMET, _TAC_US_DOMESTIC_WS_SIGMET)
        for match in pattern.finditer(normalized)
    ]
    spans.sort(key=lambda item: (item[0], item[1]))
    reports: list[str] = []
    last_end = -1
    for start, end, report in spans:
        if _span_overlaps_prior(start, last_end):
            continue
        if report:
            reports.append(report)
            last_end = end
    return reports


def map_t1t2(tac_tt: str) -> str:
    """
    Map a TAC ``T1T2`` designator to the IWXXM (L*) designator.

    Parameters
    ----------
    tac_tt : str
        Two-letter TAC data type designator (e.g. ``SA``, ``FN``).

    Returns
    -------
    str
        IWXXM ``T1T2`` (e.g. ``LA``, ``LN``).

    Raises
    ------
    ValueError
        When ``tac_tt`` is not in the EV-029 aviation map.
    """
    key = tac_tt.strip().upper()
    try:
        return _TAC_TO_IWXXM[key]
    except KeyError as exc:
        raise ValueError(f"unsupported TAC T1T2 for IWXXM map: {tac_tt!r}") from exc


def bbb_to_report_status(bbb: str | None) -> ReportStatus:
    """
    Map optional BBB to IWXXM ``reportStatus``.

    Parameters
    ----------
    bbb : str | None
        BBB indicator (``AAx`` / ``CCx`` / ``RRx`` with x ∈ A…X), or ``None``.

    Returns
    -------
    ReportStatus
        ``NORMAL``, ``AMENDMENT``, or ``CORRECTION``.

    Raises
    ------
    BulletinSplitError
        When ``bbb`` is present but not an accepted prefix family.
    """
    if bbb is None or bbb == "":
        return "NORMAL"
    token = bbb.strip().upper()
    if not _BBB_VALID.match(token):
        raise BulletinSplitError(
            "invalid_bbb",
            f"invalid WMO AHL BBB (expected AA/CC/RR + A…X): {bbb!r}",
        )
    if token.startswith("AA"):
        return "AMENDMENT"
    if token.startswith("CC"):
        return "CORRECTION"
    return "NORMAL"


def parse_ahl(line_or_text: str) -> AhlParts:
    """
    Parse a WMO abbreviated heading line (first matching line).

    Parameters
    ----------
    line_or_text : str
        A single AHL line, or text whose first non-empty line is the AHL.

    Returns
    -------
    AhlParts
        Parsed fields plus derived ``iwxxm_tt`` and ``report_status``.

    Raises
    ------
    BulletinSplitError
        When the heading cannot be parsed, ``T1T2`` is unknown, or BBB is invalid.
    """
    raw = line_or_text.strip()
    if not raw:
        raise BulletinSplitError("bulletin_split_failed", "Empty AHL input")
    first = raw.splitlines()[0].strip()
    match = _AHL_LINE.match(first)
    if match is None:
        raise BulletinSplitError(
            "bulletin_split_failed",
            f"Cannot parse WMO AHL header: {first!r}",
        )
    groups = match.groupdict()
    tt = groups["tt"]
    if tt not in _TAC_TO_IWXXM:
        raise BulletinSplitError(
            "bulletin_split_failed",
            f"Unsupported TAC T1T2 in AHL: {tt!r}",
        )
    bbb_raw = groups.get("bbb")
    bbb: str | None
    if bbb_raw:
        bbb = bbb_raw.upper()
        # Validate via reportStatus map (rejects Y/Z third letter and non-families)
        status = bbb_to_report_status(bbb)
    else:
        bbb = None
        status = "NORMAL"
    iwxxm_tt = _TAC_TO_IWXXM[tt]
    return AhlParts(
        ahl=first,
        tt=tt,
        aa=groups["aa"],
        ii=groups["ii"],
        cccc=groups["cccc"],
        yygggg=groups["yygggg"],
        bbb=bbb,
        iwxxm_tt=iwxxm_tt,
        report_status=status,
    )


def format_ahl(parts: AhlParts) -> str:
    """
    Format ``AhlParts`` as a single WMO AHL line (TAC ``T1T2``).

    Parameters
    ----------
    parts : AhlParts
        Parsed or constructed AHL parts.

    Returns
    -------
    str
        ``T1T2A1A2ii CCCC YYGGgg [BBB]``.

    Raises
    ------
    BulletinSplitError
        When BBB is present but invalid.
    """
    tt = parts.tt.strip().upper()
    aa = parts.aa.strip().upper()
    ii = parts.ii.strip()
    cccc = parts.cccc.strip().upper()
    yygggg = parts.yygggg.strip()
    if not re.fullmatch(r"[A-Z]{2}", tt):
        raise BulletinSplitError("bulletin_split_failed", f"invalid AHL tt: {parts.tt!r}")
    if not re.fullmatch(r"[A-Z]{2}", aa):
        raise BulletinSplitError("bulletin_split_failed", f"invalid AHL aa: {parts.aa!r}")
    if not re.fullmatch(r"\d{2}", ii):
        raise BulletinSplitError("bulletin_split_failed", f"invalid AHL ii: {parts.ii!r}")
    if not re.fullmatch(r"[A-Z]{4}", cccc):
        raise BulletinSplitError("bulletin_split_failed", f"invalid AHL cccc: {parts.cccc!r}")
    if not re.fullmatch(r"\d{6}", yygggg):
        raise BulletinSplitError("bulletin_split_failed", f"invalid AHL yygggg: {parts.yygggg!r}")
    line = f"{tt}{aa}{ii} {cccc} {yygggg}"
    if parts.bbb:
        bbb_u = parts.bbb.strip().upper()
        bbb_to_report_status(bbb_u)  # validate
        line = f"{line} {bbb_u}"
    return line


def iwxxm_filename(
    parts: AhlParts,
    *,
    issued_at: datetime,
    gzip: bool = False,
    fractional: str | None = None,
) -> str:
    """
    Build an IWXXM AMHS / FTBP filename using the **IWXXM** ``T1T2``.

    Parameters
    ----------
    parts : AhlParts
        AHL parts (must include ``iwxxm_tt``).

    issued_at : datetime
        UTC (or aware) issue timestamp for the ``_C_CCCC_yyyyMMddhhmmss`` segment.

    gzip : bool, optional
        When ``True``, append ``.gz``.

    fractional : str | None, optional
        Optional fractional-second / sequence suffix ``ffffff``.

    Returns
    -------
    str
        ``A_…xml`` or ``A_…xml.gz``.
    """
    ts = issued_at.astimezone(UTC).strftime("%Y%m%d%H%M%S")
    bbb = (parts.bbb or "").strip().upper()
    head = f"A_{parts.iwxxm_tt}{parts.aa}{parts.ii}{parts.cccc}{parts.yygggg}{bbb}"
    mid = f"_C_{parts.cccc}_{ts}"
    if fractional:
        mid = f"{mid}_{fractional}"
    suffix = ".xml.gz" if gzip else ".xml"
    return f"{head}{mid}{suffix}"


def split_bulletin(text: str, *, product: str = "METAR") -> BulletinSplit:
    """
    Parse a WMO AHL bulletin and return ordered TAC report strings.

    Parameters
    ----------
    text : str
        Full bulletin text including the AHL line and one or more TAC reports.

    product : str, optional
        Product hint selecting the AHL dialect (``METAR``, ``SPECI``, ``TAF``,
        ``SIGMET`` for WS/WV/WC, ``AIRMET`` for WA, ``VAA`` for FV, ``TCA``
        for FK, or ``SWXA`` for FN).

    Returns
    -------
    BulletinSplit
        AHL metadata plus the list of TAC reports.

    Raises
    ------
    BulletinSplitError
        When the AHL cannot be parsed (``bulletin_split_failed`` / ``invalid_bbb``)
        or no reports are found after a valid AHL (``empty_bulletin``).
    """
    product_key = product.strip().upper()
    allowed_tt = _PRODUCT_TT.get(product_key)
    body_re = _PRODUCT_BODY_RE.get(product_key)
    if allowed_tt is None or body_re is None:
        raise BulletinSplitError(
            "bulletin_split_failed",
            f"Unsupported product for bulletin split: {product!r}",
        )

    # Locate first AHL-shaped line, then validate via parse_ahl (strict BBB)
    ahl_match = None
    for line in text.splitlines():
        stripped = line.strip()
        if not stripped:
            continue
        if _AHL_LINE.match(stripped):
            ahl_match = stripped
            break
    if ahl_match is None:
        raise BulletinSplitError(
            "bulletin_split_failed",
            "Cannot parse WMO AHL header for bulletin split",
        )

    parts = parse_ahl(ahl_match)
    if parts.tt not in allowed_tt:
        raise BulletinSplitError(
            "bulletin_split_failed",
            f"AHL T1T2 {parts.tt!r} does not match product {product_key!r}",
        )

    # Only scan TAC reports after the AHL so pre-header noise cannot inflate the bulletin
    ahl_pos = text.find(ahl_match)
    body_text = text[ahl_pos + len(ahl_match) :]
    if product_key == "SIGMET":
        reports = _find_sigmet_reports(body_text)
    else:
        reports = [m.group(0).strip() for m in body_re.finditer(body_text)]
    if not reports:
        raise BulletinSplitError(
            "empty_bulletin",
            "No TAC reports found after AHL header",
        )

    if product_key == "SPECI":
        reports = [r for r in reports if r.upper().startswith("SPECI")]
    elif product_key == "METAR":
        reports = [r for r in reports if r.upper().startswith("METAR")]
    elif product_key == "TAF":
        reports = [r for r in reports if r.startswith("TAF")]
    elif product_key == "SIGMET":
        # Keep FIR / multi-FIR, CONVECTIVE, and domestic WS SIGMET; reject misrouted advisories.
        reports = [r for r in reports if _is_kept_sigmet_report(r)]
    elif product_key == "AIRMET":
        reports = [r for r in reports if re.match(r"^[A-Z]{4}\s+AIRMET\s+", r, re.IGNORECASE)]
    elif product_key == "VAA":
        reports = [r for r in reports if re.match(r"^VA\s+ADVISORY\b", r, re.IGNORECASE)]
    elif product_key == "TCA":
        reports = [r for r in reports if re.match(r"^TC\s+ADVISORY\b", r, re.IGNORECASE)]
    elif product_key == "SWXA":
        reports = [r for r in reports if re.match(r"^SWX\s+ADVISORY\b", r, re.IGNORECASE)]
    elif product_key == "VONA":
        reports = [r for r in reports if re.match(r"^VONA\b", r, re.IGNORECASE)]

    if not reports:
        raise BulletinSplitError(
            "empty_bulletin",
            f"No {product_key} TAC reports found after AHL header",
        )

    meta = BulletinMeta(
        ahl=parts.ahl,
        report_count=len(reports),
        tt=parts.tt,
        aa=parts.aa,
        cccc=parts.cccc,
        yygggg=parts.yygggg,
        bbb=parts.bbb,
        ii=parts.ii,
        report_status=parts.report_status,
    )
    return BulletinSplit(meta=meta, reports=reports)


def text_has_ahl(text: str) -> bool:
    """
    Return True when the first non-empty line looks like a WMO AHL heading.

    Parameters
    ----------
    text : str
        Bulletin or TAC paste.

    Returns
    -------
    bool
        True when an AHL-shaped line is present before any body text.
    """
    for line in text.splitlines():
        stripped = line.strip()
        if not stripped:
            continue
        return _AHL_LINE.match(stripped.upper()) is not None
    return False


def apply_operator_ahl(text: str, ahl: str | None) -> str:
    """
    Prefix a validated operator AHL when ``text`` has no heading.

    Parameters
    ----------
    text : str
        Bulletin or TAC body (may already include an AHL).
    ahl : str | None
        Operator-supplied AHL line. Empty or None leaves ``text`` unchanged.

    Returns
    -------
    str
        Text ready for :func:`split_bulletin`. Embedded AHL wins over operator AHL.

    Raises
    ------
    BulletinSplitError
        When ``ahl`` is non-empty but cannot be parsed.
    """
    body = text or ""
    ahl_raw = (ahl or "").strip()
    if not ahl_raw:
        return body
    parts = parse_ahl(ahl_raw)
    if text_has_ahl(body):
        return body
    stripped = body.lstrip()
    if not stripped:
        return parts.ahl
    return f"{parts.ahl}\n{stripped}"
