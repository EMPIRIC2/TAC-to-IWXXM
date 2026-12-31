"""Logs and metrics of the app."""

from .http_metrics import install_fastapi_observability
from .json_log import JsonLogFormatter
from .logging_setup import setup_logging
from .loki import LokiHandler
from .metrics import get_or_create_histogram, record_translation_metric
from .redaction import SecretRedactFilter

__all__ = [
    "JsonLogFormatter",
    "LokiHandler",
    "SecretRedactFilter",
    "get_or_create_histogram",
    "install_fastapi_observability",
    "record_translation_metric",
    "setup_logging",
]
