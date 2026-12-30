#!/usr/bin/env python3
"""Regenerate the WMO lists of tac-validate and of the forms (EV-050 / AC1).

Offline only — reads vendor/schemas/iwxxm-codelists CSV + pin RDF.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

_REPO = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(_REPO / "packages" / "tac-validate" / "src"))

from tac_validate.membership import write_membership_artifact  # noqa: E402

FIELD_CHOICES = _REPO / "apps/frontend/src/data/fieldChoices.json"

_CONCEPT = re.compile(
    r"<skos:notation>([^<]+)</skos:notation>\s*"
    r'<rdfs:label xml:lang="en">([^<]+)</rdfs:label>'
)
# Dropdown -> registers of the pinned IWXXM release, joined in this order.
_REGISTERS = {
    "sigmetHazard": ("49-2-SigWxPhenomena",),
    "airmetHazard": ("49-2-AirWxPhenomena",),
    "visibilityCause": ("49-2-WeatherCausingVisibilityReduction",),
    "colourCode": ("49-2-AviationColourCode", "iwxxm-AviationColourCode"),
    "spaceWeatherArea": ("49-2-SpaceWxLocation",),
}
# Values that a report writes in another way than the register does.
_TAC_CODES = {"VA": "VA CLD", "SEV ICE FZRA": "SEV ICE (FZRA)"}
# One register holds the effect and its strength in one name, like HF_COM_MOD.
_EFFECT_WORDS = {
    "HF COM": "High-frequency radio",
    "GNSS": "Satellite navigation",
    "RADIATION": "Radiation at flight levels",
    "SATCOM": "Satellite communication",
}
_STRENGTH_WORDS = {"MOD": "Moderate", "SEV": "Severe"}


def _register(root: Path, iwxxm_version: str, name: str) -> dict[str, str]:
    """Read the values of one register with their words."""
    folder = root / "vendor/schemas/iwxxm" / iwxxm_version / "IWXXM/rule"
    text = (folder / f"codes.wmo.int-{name}.rdf").read_text(encoding="utf-8")
    title = name.rsplit("-", 1)[1]
    return {
        code: " ".join(words.split())
        for code, words in _CONCEPT.findall(text)
        if code != title
    }


def _choices(values: dict[str, str]) -> list[dict[str, str]]:
    """Give each value as code and words, in the order of the codes."""
    return [{"code": code, "words": values[code]} for code in sorted(values)]


def field_choices(
    root: Path, iwxxm_version: str = "2025-2"
) -> dict[str, list[dict[str, str]]]:
    """Build the lists of the form dropdowns from the pinned registers."""
    lists = {}
    for name, registers in _REGISTERS.items():
        values: dict[str, str] = {}
        for register in registers:
            values.update(_register(root, iwxxm_version, register))
        if name == "colourCode":
            # The register gives a long description in place of a name.
            values = {code: code.replace("_", " ").capitalize() for code in values}
        spaced = {code.replace("_", " "): words for code, words in values.items()}
        if name.endswith("Hazard"):
            spaced = {
                _TAC_CODES.get(code, code): words for code, words in spaced.items()
            }
        lists[name] = _choices(spaced)
    pairs = [
        code.replace("_", " ").rsplit(" ", 1)
        for code in _register(root, iwxxm_version, "49-2-SpaceWxPhenomena")
    ]
    lists["spaceWeatherEffect"] = _choices(
        {effect: _EFFECT_WORDS[effect] for effect, _ in pairs}
    )
    lists["spaceWeatherStrength"] = _choices(
        {strength: _STRENGTH_WORDS[strength] for _, strength in pairs}
    )
    return lists


def write_field_choices(
    root: Path, iwxxm_version: str = "2025-2", dest: Path | None = None
) -> Path:
    """Write the dropdown lists that the browser forms load."""
    path = FIELD_CHOICES if dest is None else dest
    payload = json.dumps(field_choices(root, iwxxm_version), indent=2)
    path.write_text(payload + "\n", encoding="utf-8")
    return path


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--iwxxm-version",
        default="2025-2",
        help="IWXXM pin line for nil RDF (default: 2025-2)",
    )
    args = parser.parse_args()
    path = write_membership_artifact(root=_REPO, iwxxm_version=args.iwxxm_version)
    print(f"wrote {path.relative_to(_REPO)}")
    choices = write_field_choices(_REPO, args.iwxxm_version)
    print(f"wrote {choices.relative_to(_REPO)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
