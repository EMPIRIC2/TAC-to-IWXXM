"""Decode one report into plain words, group by group.

[Corpus: api §decode-tac] [Corpus: product §F9]
"""

from __future__ import annotations

from tac_decoding import set_location_name_resolver

from src.models.public_api import DecodeResidual, DecodeResponse, DecodeSegment
from src.services.airport_name_lookup import lookup_airport_name
from src.utilities.decode_iwxxm_pairing import pair_segments
from tac2iwxxm import decode_tac


def decode_report(tac: str, product: str) -> DecodeResponse:
    """
    Decode a report and pair each group with its IWXXM element.

    Parameters
    ----------
    tac : str
        Report text.
    product : str
        TAC product in upper case.

    Returns
    -------
    DecodeResponse
        Decoded groups, text that could not be decoded, and a summary.
    """
    set_location_name_resolver(lookup_airport_name)
    result = decode_tac(tac, product=product)
    pairs = pair_segments(tac, product, result.segments)
    return DecodeResponse(
        segments=[
            DecodeSegment(
                start=segment.start,
                end=segment.end,
                code=segment.code,
                explanation=segment.explanation,
                iwxxm_element=pair.element,
                iwxxm_fragment=pair.fragment,
            )
            for segment, pair in zip(result.segments, pairs, strict=True)
        ],
        residuals=[DecodeResidual(start=item.start, end=item.end, text=item.text) for item in result.residuals],
        summary=result.summary,
    )


__all__ = ["decode_report"]
