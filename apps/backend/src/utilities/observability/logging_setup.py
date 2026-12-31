"""Set up the logs of a service."""

from __future__ import annotations

import logging
import os

from .json_log import JsonLogFormatter
from .loki import LokiHandler
from .redaction import install_secret_filter


def setup_logging(service_name: str) -> None:
    """Write logs as JSON, and send them to Loki when ``LOKI_PUSH_URL`` is set.

    Secrets are removed only from the loggers that ``install_secret_filter`` names.

    Parameters
    ----------
    service_name : str
        Name of this service in the logs.

    Examples
    --------
    >>> from unittest.mock import patch
    >>> root = logging.Logger("example")
    >>> with (
    ...     patch.dict(os.environ, {"LOKI_PUSH_URL": ""}),
    ...     patch.object(logging, "getLogger", return_value=root),
    ...     patch(f"{setup_logging.__module__}.install_secret_filter"),
    ... ):
    ...     setup_logging(service_name="backend")
    >>> isinstance(root.handlers[0].formatter, JsonLogFormatter)
    True
    """
    root_logger = logging.getLogger()
    level = os.getenv("LOG_LEVEL", "INFO").upper()
    root_logger.setLevel(level)

    formatter = JsonLogFormatter()
    if not root_logger.handlers:
        stream_handler = logging.StreamHandler()
        stream_handler.setFormatter(formatter)
        root_logger.addHandler(stream_handler)
    else:
        for handler in root_logger.handlers:
            handler.setFormatter(formatter)

    if os.getenv("LOKI_PUSH_URL", "").strip():
        has_loki = any(isinstance(handler, LokiHandler) for handler in root_logger.handlers)
        if not has_loki:
            loki_handler = LokiHandler(service_name=service_name)
            loki_handler.setFormatter(formatter)
            root_logger.addHandler(loki_handler)

    install_secret_filter()
