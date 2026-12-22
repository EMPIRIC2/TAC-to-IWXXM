"""A METAR or SPECI that cannot be translated still gives schema-valid IWXXM.

The shell put ``observationTime`` before ``aerodrome``, which the XSD rejects.
[Corpus: product §F6] [Corpus: tests]
"""

from __future__ import annotations

import pytest

from tac2iwxxm import convert


@pytest.mark.parametrize("version", ["2023-1", "2025-2"])
@pytest.mark.parametrize(
    ("product", "tac"),
    [
        ("METAR", "METAR DAOF 152000Z 06003KT 4500 DU NSC 18/// Q1027="),
        ("SPECI", "SPECI KJFK 121151Z INVALID="),
    ],
)
def test_failed_shell_puts_aerodrome_before_observation_time(product: str, tac: str, version: str) -> None:
    xml = convert(tac, product=product, profile="ICAO_2025", iwxxm_version=version).xml
    assert xml is not None
    assert "translationFailedTAC=" in xml
    order = [xml.index(f"<iwxxm:{name}>") for name in ("issueTime", "aerodrome", "observationTime")]
    assert order == sorted(order)
