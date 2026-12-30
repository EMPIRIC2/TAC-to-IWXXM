"""Coverage for scripts/iwxxm/harvest_wmo_membership.py."""

from __future__ import annotations

import json
import re
import shutil
from pathlib import Path
from unittest.mock import patch

import pytest
import scripts.iwxxm.harvest_wmo_membership as harvest
from tac_validate.membership import load_membership_sets


@pytest.mark.unit
def test_main_writes_artifact(capsys: pytest.CaptureFixture[str]) -> None:
    out = (
        harvest._REPO
        / "packages/tac-validate/src/tac_validate/data/wmo_membership.json"
    )
    with (
        patch(
            "scripts.iwxxm.harvest_wmo_membership.write_membership_artifact",
            return_value=out,
        ) as write,
        patch.object(
            harvest, "write_field_choices", return_value=harvest.FIELD_CHOICES
        ),
        patch("sys.argv", ["harvest_wmo_membership.py"]),
    ):
        assert harvest.main() == 0
    write.assert_called_once()
    assert "wmo_membership.json" in capsys.readouterr().out


@pytest.mark.unit
def test_main_custom_version() -> None:
    out = harvest._REPO / "artifact.json"
    with (
        patch(
            "scripts.iwxxm.harvest_wmo_membership.write_membership_artifact",
            return_value=out,
        ) as write,
        patch.object(
            harvest, "write_field_choices", return_value=harvest.FIELD_CHOICES
        ) as choices,
        patch("sys.argv", ["harvest_wmo_membership.py", "--iwxxm-version", "2023-1"]),
    ):
        assert harvest.main() == 0
    write.assert_called_once_with(root=harvest._REPO, iwxxm_version="2023-1")
    choices.assert_called_once_with(harvest._REPO, "2023-1")


# Dropdown -> the lists of the checker that it must match.
_FAMILIES = {
    "sigmetHazard": ("sigwx_phenomena",),
    "airmetHazard": ("airwx_phenomena",),
    "visibilityCause": ("visibility_causes",),
    "colourCode": ("aviation_colours", "aviation_colours_iwxxm"),
    "spaceWeatherArea": ("spacewx_locations",),
}


def _codes(name: str) -> list[str]:
    choices = json.loads(harvest.FIELD_CHOICES.read_text(encoding="utf-8"))
    return [choice["code"] for choice in choices[name]]


@pytest.mark.unit
@pytest.mark.parametrize("name", sorted(_FAMILIES))
def test_AC40_dropdown_lists_every_value_the_checker_knows(name: str) -> None:
    sets = load_membership_sets()
    known = {value for family in _FAMILIES[name] for value in sets[family]}
    listed = {
        code.replace(" CLD", "") if code == "VA CLD" else re.sub(r"[()]", "", code)
        for code in _codes(name)
    }
    assert {code.replace(" ", "_") for code in listed} == known


@pytest.mark.unit
def test_AC40_effect_and_strength_come_from_one_register() -> None:
    pairs = {
        f"{effect} {strength}".replace(" ", "_")
        for effect in _codes("spaceWeatherEffect")
        for strength in _codes("spaceWeatherStrength")
    }
    assert pairs == set(load_membership_sets()["spacewx_phenomena"])


@pytest.mark.unit
def test_AC40_saved_lists_match_the_registers() -> None:
    saved = json.loads(harvest.FIELD_CHOICES.read_text(encoding="utf-8"))
    assert saved == harvest.field_choices(harvest._REPO)


@pytest.mark.unit
def test_AC40_a_removed_register_value_changes_the_list(tmp_path: Path) -> None:
    folder = "vendor/schemas/iwxxm/2025-2/IWXXM/rule"
    shutil.copytree(harvest._REPO / folder, tmp_path / folder)
    register = tmp_path / folder / "codes.wmo.int-49-2-SigWxPhenomena.rdf"
    text = register.read_text(encoding="utf-8")
    register.write_text(text.replace("<skos:notation>SEV_MTW<", "<x>SEV_MTW<"))
    dest = harvest.write_field_choices(tmp_path, dest=tmp_path / "choices.json")
    hazards = json.loads(dest.read_text(encoding="utf-8"))["sigmetHazard"]
    assert "SEV MTW" not in [choice["code"] for choice in hazards]
    assert len(hazards) == len(_codes("sigmetHazard")) - 1
