"""Split part body (exec'd into package namespace)."""

from __future__ import annotations


def parse_taf(tac: str, *, product: str = "TAF") -> dict[str, Any]:
    """
    Parse a single TAF TAC report into a versioned IR dict.

    Parameters
    ----------
    tac : str
        TAC text (optional leading ``TAF`` keyword).

    product : str, optional
        Expected ``TAF``.

    Returns
    -------
    dict
        Intermediate representation for annex3 emit.

    Raises
    ------
    ValueError
        When the product mismatches or required groups are missing.
    """
    if product.upper() != "TAF":
        raise ValueError(f"product mismatch: expected TAF, found {product}")

    text = tac.strip()
    # Drop a leading abbreviated heading (FT/FC…) so GTS paste matches METAR/SPECI.
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    if len(lines) >= 2:
        try:
            parse_ahl(lines[0])
        except BulletinSplitError:
            pass
        else:
            lines = lines[1:]
    text = "\n".join(lines).strip().rstrip("=").strip()
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    joined = " ".join(lines)
    if not joined.upper().startswith("TAF"):
        joined = f"TAF {joined}"

    mods = _modifier_flags(joined)

    match = _TAF.match(joined)
    if match is None:
        upper = joined.upper()
        tokens = upper.replace("=", " ").split()
        hit = find_taf_issue_time_hit(tokens, core=upper, body_start=0)
        if hit is not None:
            raise ValueError(incomplete_issue_time_message(hit.token, kind=hit.kind))
        raise ValueError("unable to parse TAF header")

    issue = match.group("issue")
    body = match.group("body") or ""
    valid_from = match.group("valid_from")
    valid_to = match.group("valid_to")
    ir: dict[str, Any] = {
        "ir_version": 1,
        "product": "TAF",
        "station": match.group("station"),
        "issue_day": int(issue[0:2]),
        "issue_hour": int(issue[2:4]),
        "issue_minute": int(issue[4:6]),
        "amendment": mods["amendment"],
        "correction": mods["correction"],
        "raw": joined,
    }
    report, remarks, rest = _split_first_report(body)
    empty = _parse_empty_report(ir, report, has_period=valid_from is not None)
    if valid_from is None or valid_to is None:
        if not ir["nil"]:
            raise ValueError("unable to parse TAF header")
    elif ir["nil"]:
        # Rule TAF-3 allows no period in a NIL report.
        _note_unread(ir, f"{valid_from}/{valid_to}")
    else:
        ir["valid_from_day"], ir["valid_from_hour"] = int(valid_from[0:2]), int(valid_from[2:4])
        ir["valid_to_day"], ir["valid_to_hour"] = int(valid_to[0:2]), int(valid_to[2:4])
    for text in (remarks, rest):
        _note_unread(ir, text)
    if empty:
        return ir

    # The temperatures can follow the last change group, but they belong to the whole TAF.
    reader = TacReader(report)
    temperatures = _parse_temperatures(ir, reader)
    if temperatures:
        ir["temperatures"] = temperatures
    report = reader.text.replace(READ, " ")
    first_change = re.search(rf"\b{_CHANGE_TOKEN}\b", report)
    split_at = len(report) if first_change is None else first_change.start()
    _parse_base_forecast(ir, report[:split_at])
    change_body = report[split_at:]

    # Australian and New Zealand groups that IWXXM cannot hold, scanned on the full body with RMK.
    national_tokens: list[str] = []
    if (taf3 := _TAF3_MARKER.search(body)) is not None:
        national_tokens.append(taf3.group(0))
    if _NZ_2000FT_WIND.search(body):
        national_tokens.append("2000FT WIND")
    if (qnh := _NZ_QNH_MNM_MAX.search(body)) is not None:
        national_tokens.append(f"QNH MNM {int(qnh.group('mnm'))} MAX {int(qnh.group('max'))}")
    if national_tokens:
        ir["national_remark_tokens"] = national_tokens

    changes = _parse_change_groups(ir, change_body)
    if changes:
        ir["change_forecasts"] = changes
        inter_tokens = [c["tac_change_indicator"] for c in changes if c.get("tac_change_indicator") == "INTER"]
        if inter_tokens:
            ir.setdefault("national_remark_tokens", []).extend(inter_tokens)

    return ir
