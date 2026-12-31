"""TC-EVPYL-MINE — Conversion IWXXM schema blocks catalog (T-B1)."""

from __future__ import annotations

from pathlib import Path

import pytest
from tac2iwxxm.conversion_schema_blocks import load_conversion_schema_blocks
from tac2iwxxm.library_assets import get_first_party_library_asset

REPO_ROOT = Path(__file__).resolve().parents[3]


def test_tc_evpyl_mine_001_catalog_has_wmo_only() -> None:
    """Catalog includes the WMO authority with non-empty cards."""
    catalog = load_conversion_schema_blocks()
    authorities = {b["authority"] for b in catalog["blocks"]}
    assert authorities == {"wmo"}
    assert catalog["iwxxm_version"] == "2025-2"
    assert all(len(b["cards"]) > 0 for b in catalog["blocks"])


def test_tc_evpyl_mine_002_known_observation_cards() -> None:
    """METAR observation cards include surface wind / visibility / RVR / cloud."""
    blocks = load_conversion_schema_blocks()["blocks"]
    card_ids = {c["id"] for b in blocks for c in b["cards"]}
    assert "iwxxm:AerodromeSurfaceWind" in card_ids
    assert "iwxxm:AerodromeHorizontalVisibility" in card_ids
    assert "iwxxm:AerodromeRunwayVisualRange" in card_ids
    assert "iwxxm:AerodromeCloud" in card_ids


def test_tc_evpyl_mine_004_conversion_library_seed_includes_blocks() -> None:
    """First-party conversion library body embeds mined schema_blocks."""
    asset = get_first_party_library_asset("LIB.CONVERSION.ICAO_2025")
    assert asset is not None
    blocks = asset.body.get("schema_blocks")
    assert isinstance(blocks, list)
    assert len(blocks) >= 1


def test_tc_evpyl_mine_005_mine_script_check_clean() -> None:
    """Committed YAML matches a fresh mine (--check)."""
    import subprocess
    import sys

    script = REPO_ROOT / "scripts" / "iwxxm" / "mine_conversion_schema_blocks.py"
    result = subprocess.run(
        [sys.executable, str(script), "--check"],
        cwd=REPO_ROOT,
        check=False,
        capture_output=True,
        text=True,
    )
    assert result.returncode == 0, result.stderr


def test_load_rejects_invalid_catalog(monkeypatch: pytest.MonkeyPatch) -> None:
    """Corrupt package data raises ValueError."""
    from tac2iwxxm import conversion_schema_blocks as mod

    class _FakePath:
        def read_text(self, encoding: str = "utf-8") -> str:
            return "schema_version: 1\n"

    class _FakeFiles:
        def joinpath(self, _name: str) -> _FakePath:
            return _FakePath()

    monkeypatch.setattr(mod.resources, "files", lambda _pkg: _FakeFiles())
    mod.load_conversion_schema_blocks.cache_clear()
    with pytest.raises(ValueError, match="missing blocks"):
        mod.load_conversion_schema_blocks()
    mod.load_conversion_schema_blocks.cache_clear()
