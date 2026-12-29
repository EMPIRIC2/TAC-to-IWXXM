"""Facade for ``observability.py`` (line-cap split)."""

import queue
import sys
import types

from . import observability_part_1 as _part1
from . import observability_part_2 as _part2
from .observability_part_1 import (
    _JWT_RE,
    _METRICS,
    HTTP_REQUEST_DURATION_SECONDS,
    HTTP_REQUESTS_TOTAL,
    METAR_CONVERSION_DURATION_SECONDS,
    METAR_CONVERSIONS_TOTAL,
    JsonLogFormatter,
    LokiHandler,
    _get_or_create_counter,
    _get_or_create_histogram,
    record_translation_metric,
)
from .observability_part_2 import (
    _AUTH_RE,
    SecretRedactFilter,
    _filters_installed,
    ensure_request_log_filters,
    install_fastapi_observability,
    setup_logging,
)

_SYNC = {
    "queue",
    "HTTP_REQUESTS_TOTAL",
    "HTTP_REQUEST_DURATION_SECONDS",
    "METAR_CONVERSIONS_TOTAL",
    "METAR_CONVERSION_DURATION_SECONDS",
    "LokiHandler",
    "record_translation_metric",
}


_ORIG: dict[str, object] = {}
for _n in _SYNC:
    for _mod in (
        _part1,
        _part2,
    ):
        if hasattr(_mod, _n):
            _ORIG.setdefault(_n, getattr(_mod, _n))


class _ObservabilityModule(types.ModuleType):
    """Sync facade attribute patches into split part modules."""

    def __setattr__(self, name: str, value: object) -> None:
        """
        Internal helper ``__setattr__``.

        Parameters
        ----------
        name : object
            Argument ``name``.
        value : object
            Argument ``value``.
        """
        if name in _SYNC:
            if hasattr(_part1, name):
                setattr(_part1, name, value)
            if hasattr(_part2, name):
                setattr(_part2, name, value)
        super().__setattr__(name, value)

    def __delattr__(self, name: str) -> None:
        """
        Internal helper ``__delattr__``.

        Parameters
        ----------
        name : object
            Argument ``name``.
        """
        if name in _ORIG and hasattr(_part1, name):
            setattr(_part1, name, _ORIG[name])
        if name in _ORIG and hasattr(_part2, name):
            setattr(_part2, name, _ORIG[name])
        super().__delattr__(name)


sys.modules[__name__].__class__ = _ObservabilityModule

__all__ = [
    "HTTP_REQUESTS_TOTAL",
    "HTTP_REQUEST_DURATION_SECONDS",
    "METAR_CONVERSIONS_TOTAL",
    "METAR_CONVERSION_DURATION_SECONDS",
    "_AUTH_RE",
    "_JWT_RE",
    "_METRICS",
    "JsonLogFormatter",
    "LokiHandler",
    "SecretRedactFilter",
    "_filters_installed",
    "_get_or_create_counter",
    "_get_or_create_histogram",
    "ensure_request_log_filters",
    "install_fastapi_observability",
    "queue",
    "record_translation_metric",
    "setup_logging",
]
