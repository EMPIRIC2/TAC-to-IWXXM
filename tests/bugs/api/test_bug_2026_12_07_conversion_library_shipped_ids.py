"""BUG-2026-12-07 — Convert accepts only shipped Conversion library ids (#1802 / #1803).

The deployed API ships the ICAO baseline only. Work sessions saved before the
cut carried ``LIB.CONVERSION.US_FAA_NWS`` / ``LIB.CONVERSION.CA_ECCC`` and the
frontend re-sent them, so Convert returned
``400 Unknown conversion library id``. The frontend now falls back to the
shipped line; this module pins the backend contract that fallback relies on:

* unshipped first-party ids are rejected with ``ValueError``;
* ``LIB.CONVERSION.ICAO_2025`` resolves;
* every id served by ``selection_options("conversion")`` resolves.

Trace: F35 / F36 (superseded) / EV-1025 / FR-042.

[Corpus: tests] [Corpus: product §F36]
"""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[3]
BACKEND_ROOT = ROOT / "apps" / "backend"
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from metar_iwxxm_api.convert_library_hard_cut import (  # noqa: E402
    resolve_engine_profile_from_conversion_library,
)
from src.services.rule_catalogs import selection_options  # noqa: E402
from tac2iwxxm.profile_registry import shipped_product_semantic_wire_ids  # noqa: E402


@pytest.mark.parametrize("line", ["US_FAA_NWS", "CA_ECCC"])
def test_bug_2026_12_07_unshipped_first_party_conversion_id_is_rejected(
    line: str,
) -> None:
    library_id = f"LIB.CONVERSION.{line}"
    with pytest.raises(ValueError, match="Unknown conversion library id"):
        resolve_engine_profile_from_conversion_library(library_id)


def test_bug_2026_12_07_icao_conversion_id_resolves() -> None:
    library_id, engine = resolve_engine_profile_from_conversion_library(
        "LIB.CONVERSION.ICAO_2025"
    )
    assert library_id == "LIB.CONVERSION.ICAO_2025"
    assert engine == "ICAO_2025"


def test_bug_2026_12_07_shipped_profiles_are_icao_only() -> None:
    assert shipped_product_semantic_wire_ids() == ("ICAO_2025",)


def test_bug_2026_12_07_every_served_conversion_option_resolves() -> None:
    options = selection_options("conversion")
    assert options, "selection-options must serve at least one Conversion library"
    served = [str(option["id"]) for option in options]
    assert "LIB.CONVERSION.ICAO_2025" in served
    for library_id in served:
        resolved_id, engine = resolve_engine_profile_from_conversion_library(library_id)
        assert resolved_id == library_id
        assert engine in shipped_product_semantic_wire_ids()
