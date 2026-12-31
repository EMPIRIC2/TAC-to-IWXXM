"""Load the detector packs of the package and of the operator, and read the detector mode."""

from __future__ import annotations

import os
from functools import lru_cache
from importlib import resources
from pathlib import Path
from typing import Literal

import yaml

from tac_validate.detectors.models import ENV_DETECTOR_DIR, ENV_DETECTOR_MODE, DetectorPack
from tac_validate.detectors.overlay import take_detector_overlay
from tac_validate.detectors.parse_rules import parse_pack


@lru_cache(maxsize=1)
def _builtin_packs() -> dict[str, DetectorPack]:
    """Read the packs of the package once; one check of a METAR needs them six times."""
    packs: dict[str, DetectorPack] = {}
    for entry in resources.files("tac_validate").joinpath("data", "detectors").iterdir():
        if entry.name.endswith((".yaml", ".yml")):
            pack = parse_pack(yaml.safe_load(entry.read_text(encoding="utf-8")), source_path=f"builtin:{entry.name}")
            packs[pack.id] = pack
    return packs


def load_detector_catalog(profile: str | None = None) -> dict[str, DetectorPack]:
    """
    Load builtin detector packs plus optional ``TAC_VALIDATE_DETECTOR_DIR``.

    An overlay with ``extends`` layers rules onto that builtin for the profile
    ids in its header. Omitting ``profile`` leaves those layers off. A new pack
    id with no ``extends`` is added for every profile.


    Parameters
    ----------
    profile : str or None, optional
        Profile id. By default ``None``.

    Returns
    -------
    dict[str, DetectorPack]
        Load builtin detector packs plus optional ``TAC_VALIDATE_DETECTOR_DIR``.
    """
    catalog = dict(_builtin_packs())
    overlay = os.environ.get(ENV_DETECTOR_DIR, "").strip()
    if overlay:
        overlay_path = Path(overlay)
        if overlay_path.is_dir():
            for path in sorted(overlay_path.glob("*.yaml")) + sorted(overlay_path.glob("*.yml")):
                raw = yaml.safe_load(path.read_text(encoding="utf-8"))
                pack = parse_pack(raw, source_path=str(path))
                layered = take_detector_overlay(raw, pack, catalog, profile=profile)
                if layered is None:
                    continue
                catalog[layered.id] = layered
    return catalog


def detector_mode() -> Literal["legacy", "shadow", "detector"]:
    """
    Return effective detector mode (default ``detector`` after R2 flip).


    Returns
    -------
    Literal['legacy', 'shadow', 'detector']
        Effective detector mode (default ``detector`` after R2 flip).
    """
    raw = os.environ.get(ENV_DETECTOR_MODE, "detector").strip().lower()
    if raw == "legacy":
        return "legacy"
    if raw == "shadow":
        return "shadow"
    return "detector"
