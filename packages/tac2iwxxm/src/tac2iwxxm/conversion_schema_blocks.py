"""Load mined Conversion IWXXM schema blocks (EVPYL Phase B / T-B1)."""

from __future__ import annotations

from functools import lru_cache
from importlib import resources
from typing import Any, cast

import yaml


@lru_cache(maxsize=1)
def load_conversion_schema_blocks() -> dict[str, Any]:
    """
    Return the mined conversion schema-blocks catalog.

    Returns
    -------
    dict[str, Any]
        Catalog with ``blocks`` list (id, label, authority, cards, …).
    """
    raw = resources.files("tac2iwxxm.data").joinpath("conversion_schema_blocks.yaml").read_text(encoding="utf-8")
    data = yaml.safe_load(raw)
    if not isinstance(data, dict) or "blocks" not in data:
        raise ValueError("conversion_schema_blocks.yaml missing blocks")
    return cast(dict[str, Any], data)
