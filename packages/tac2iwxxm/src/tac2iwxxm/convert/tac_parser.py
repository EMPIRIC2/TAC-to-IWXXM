"""Read a TAC into the values that the XML writers use."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from tac_decoding.match import MatchContext, match_tac
from tac_decoding.packs import load_packs

from tac2iwxxm.pack_ir_map import PackIrMapError, map_spans_to_convert_ir, pack_id_for_product
from tac2iwxxm.slot_builders.metar_speci import parse_metar_speci
from tac2iwxxm.slot_builders.sigmet_airmet import parse_airmet, parse_sigmet
from tac2iwxxm.slot_builders.swxa import parse_swxa
from tac2iwxxm.slot_builders.taf import parse_taf
from tac2iwxxm.slot_builders.vaa_tca import parse_tca, parse_vaa
from tac2iwxxm.slot_builders.vona import parse_vona


def _parse(product: str, tac: str) -> dict[str, Any]:
    """
    Internal helper ``_parse``.

    Parameters
    ----------
    product : str
        Argument ``product``.

    tac : str
        Argument ``tac``.

    Returns
    -------
    dict[str, Any]
        Return value.
    """
    parsers: dict[str, Callable[..., dict[str, Any]]] = {
        "METAR": parse_metar_speci,
        "SPECI": parse_metar_speci,
        "TAF": parse_taf,
        "SIGMET": parse_sigmet,
        "AIRMET": parse_airmet,
        "VAA": parse_vaa,
        "TCA": parse_tca,
        "SWXA": parse_swxa,
        "VONA": parse_vona,
    }
    return parsers[product](tac, product=product)


def _parse_pack_ir(
    product: str,
    tac: str,
    *,
    iwxxm_version: str,
    profile: str,
) -> dict[str, Any]:
    """
    Internal helper ``_parse_pack_ir``.

    Parameters
    ----------
    product : str
        Argument ``product``.

    tac : str
        Argument ``tac``.

    iwxxm_version : str
        Argument ``iwxxm_version``.

    profile : str
        Argument ``profile``.

    Returns
    -------
    dict[str, Any]
        Return value.
    """
    packs = {item.id: item for item in load_packs(profile)}
    pack_id = pack_id_for_product(product, tac)
    pack = packs.get(pack_id)
    if pack is None:
        msg = f"no pack for product {product!r} ({pack_id})"
        raise PackIrMapError(msg)
    matched = match_tac(
        tac,
        pack,
        context=MatchContext(iwxxm_version=iwxxm_version, profile=profile),
        explanations=False,
    )
    return map_spans_to_convert_ir(matched, tac=tac, product=product)


def parse_for_convert(
    product: str,
    tac: str,
    *,
    ir_source: str,
    iwxxm_version: str,
    profile: str,
    ir_source_explicit: bool,
) -> dict[str, Any]:
    """
    Read a report into named values, with the pattern files or with the parser.

    Parameters
    ----------
    product : str
        Product name, such as ``METAR``.
    tac : str
        Text of one report.
    ir_source : str
        ``pack`` for the pattern files, else the parser.
    iwxxm_version : str
        IWXXM version.
    profile : str
        Profile name.
    ir_source_explicit : bool
        True when the caller chose the source, so a pattern file that fails is an error.

    Returns
    -------
    dict[str, Any]
        Values read from the report.

    Examples
    --------
    >>> parse_for_convert("TAF", "TAF YUDO 151700Z NIL=", ir_source="legacy", iwxxm_version="2025-2", profile="ICAO_2025", ir_source_explicit=False)["station"]
    'YUDO'
    """
    if ir_source == "pack":
        try:
            return _parse_pack_ir(product, tac, iwxxm_version=iwxxm_version, profile=profile)
        except PackIrMapError:
            if ir_source_explicit:
                raise
            # auto/default: incomplete packs fall back to the legacy parser.
            return _parse(product, tac)
    return _parse(product, tac)


__all__ = ["parse_for_convert"]
