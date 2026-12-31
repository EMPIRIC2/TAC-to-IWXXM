"""Choose the function that writes the XML of each product."""

from tac2iwxxm.emit_map.catalog import (
    ENV_EMIT_MAP_DIR,
    check_emit_map_overlay_dir,
    clear_emit_map_catalog_cache,
    load_emit_map_catalog,
    resolve_emit_map,
)
from tac2iwxxm.emit_map.writer import emit_with_map
from tac2iwxxm.models import EmitMap, EmitMapError

__all__ = [
    "ENV_EMIT_MAP_DIR",
    "EmitMap",
    "EmitMapError",
    "check_emit_map_overlay_dir",
    "clear_emit_map_catalog_cache",
    "emit_with_map",
    "load_emit_map_catalog",
    "resolve_emit_map",
]
