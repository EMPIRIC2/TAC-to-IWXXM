"""Exercise ModuleType facade setattr/delattr sync used after line-cap splits."""

from __future__ import annotations

from types import SimpleNamespace

import pytest


def _pulse_delattr(mod: object, name: str, original: object) -> None:
    """Hit facade ``__delattr__`` then restore the real binding for later tests."""
    setattr(mod, name, object())
    delattr(mod, name)
    setattr(mod, name, original)


def test_wmo_codelists_client_facade_sync() -> None:
    from src.clients import wmo_codelists_client as mod
    from src.clients import wmo_codelists_client_part_1 as part1
    from src.clients import wmo_codelists_client_part_2 as part2

    original_flag = mod.REQUESTS_AVAILABLE
    original_requests = mod.requests
    original_parser = mod.CodeListParser
    mod._ORIG["REQUESTS_AVAILABLE"] = original_flag  # type: ignore[attr-defined]
    mod._ORIG["requests"] = original_requests  # type: ignore[attr-defined]
    try:
        mod.REQUESTS_AVAILABLE = False
        mod.CodeListParser = original_parser
        _pulse_delattr(mod, "REQUESTS_AVAILABLE", original_flag)
        saved = part2.REQUESTS_AVAILABLE
        delattr(part2, "REQUESTS_AVAILABLE")
        try:
            mod.REQUESTS_AVAILABLE = True
        finally:
            part2.REQUESTS_AVAILABLE = saved
        mod._facade_probe_unsynced = 0
        delattr(mod, "_facade_probe_unsynced")
    finally:
        mod.REQUESTS_AVAILABLE = original_flag
        mod.requests = original_requests
        mod.CodeListParser = original_parser
        part1.REQUESTS_AVAILABLE = original_flag
        part2.REQUESTS_AVAILABLE = original_flag
        part1.requests = original_requests
        part2.requests = original_requests


def test_codelist_parser_facade_sync() -> None:
    from src.utilities import codelist_parser as mod
    from src.utilities import codelist_parser_part_1 as part1
    from src.utilities import codelist_parser_part_3 as part3

    original_flag = mod.REQUESTS_AVAILABLE
    original_registry = mod._registry
    original_parser = mod.CodeListParser
    mod._ORIG["REQUESTS_AVAILABLE"] = original_flag  # type: ignore[attr-defined]
    mod._ORIG["_registry"] = original_registry  # type: ignore[attr-defined]
    mod._ORIG["CodeListParser"] = original_parser  # type: ignore[attr-defined]
    try:
        mod.REQUESTS_AVAILABLE = False
        mod._registry = object()  # type: ignore[assignment]
        mod.CodeListParser = original_parser
        _pulse_delattr(mod, "REQUESTS_AVAILABLE", original_flag)
        _pulse_delattr(mod, "_registry", original_registry)
        mod._facade_probe_unsynced = 1
        delattr(mod, "_facade_probe_unsynced")
    finally:
        mod.REQUESTS_AVAILABLE = original_flag
        mod._registry = original_registry
        mod.CodeListParser = original_parser
        part1.REQUESTS_AVAILABLE = original_flag
        part3._registry = original_registry  # type: ignore[attr-defined]
        part3.CodeListParser = original_parser  # type: ignore[attr-defined]


def test_schema_registry_facade_sync() -> None:
    from src.utilities import schema_registry as mod
    from src.utilities import schema_registry_part_2 as part2
    from src.utilities import schema_registry_part_3 as part3

    original_versions = mod.SUPPORTED_VERSIONS
    original_registry = mod._registry_instance
    mod._ORIG["SUPPORTED_VERSIONS"] = original_versions  # type: ignore[attr-defined]
    try:
        mod._facade_probe_unsynced = 1
        delattr(mod, "_facade_probe_unsynced")
        mod._registry_instance = None
        if not hasattr(part3, "SUPPORTED_VERSIONS"):
            part3.SUPPORTED_VERSIONS = original_versions  # type: ignore[attr-defined]
        _pulse_delattr(mod, "SUPPORTED_VERSIONS", original_versions)
    finally:
        mod.SUPPORTED_VERSIONS = original_versions
        mod._registry_instance = original_registry
        part2.SUPPORTED_VERSIONS = original_versions  # type: ignore[attr-defined]
        part3._registry_instance = original_registry  # type: ignore[attr-defined]
