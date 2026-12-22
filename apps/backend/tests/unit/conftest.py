"""Unit-test fixtures for facade/part monkeypatch compatibility."""

from __future__ import annotations

import os
from contextlib import ExitStack

import pytest

# CI sets these for deploy jobs. Unit tests must never open or write to that
# database, so drop them before any test module or app start-up reads them.
for _name in ("DATABASE_URL", "SUPABASE_DB_URL", "LIVE_MAP_CACHE_URL"):
    os.environ.pop(_name, None)


@pytest.fixture(autouse=True)
def _broadcast_split_service_patches(monkeypatch: pytest.MonkeyPatch) -> None:
    """Keep ``patch.object`` on thin facades in sync with split part modules."""
    import unittest.mock as um

    from src.services import conversion_profiles_service as cps
    from src.services import conversion_profiles_service_part_1 as cps_p1
    from src.services import conversion_profiles_service_part_2 as cps_p2
    from src.services import conversion_profiles_service_part_2_mixin_1 as cps_m1
    from src.services import conversion_profiles_service_part_2_mixin_1_mixin_1 as cps_m2
    from src.services import conversion_profiles_service_part_2_mixin_1_mixin_1_mixin_1 as cps_m3

    targets = {
        cps: [cps_p1, cps_p2, cps_m1, cps_m2, cps_m3],
    }
    real_object = um.patch.object

    def _object(target, attribute, *args, **kwargs):
        parts = targets.get(target)
        if parts is None:
            return real_object(target, attribute, *args, **kwargs)
        primary = real_object(target, attribute, *args, **kwargs)

        class _Combined:
            def __enter__(self):
                self._stack = ExitStack()
                self._stack.__enter__()
                mock = self._stack.enter_context(primary)
                for mod in parts:
                    if hasattr(mod, attribute):
                        self._stack.enter_context(real_object(mod, attribute, mock))
                return mock

            def __exit__(self, *exc):
                return self._stack.__exit__(*exc)

        return _Combined()

    monkeypatch.setattr(um.patch, "object", _object)
    return


@pytest.fixture(autouse=True)
def _reset_map_data_provider_caches(request: pytest.FixtureRequest) -> None:
    if "test_map_data_providers" not in request.node.nodeid:
        yield
        return
    from map_data_providers_test_support import reset_provider_caches_enter, reset_provider_caches_exit

    reset_provider_caches_enter()
    yield
    reset_provider_caches_exit()
