"""Write log records as JSON."""

from __future__ import annotations

import json
import logging
import os
from datetime import UTC, datetime


class JsonLogFormatter(logging.Formatter):
    """Writes each log record as one line of JSON.

    Attributes
    ----------
    datefmt : str | None
        Not used. The time is always UTC in ISO form.
    """

    def format(self, record: logging.LogRecord) -> str:
        """Write one record as JSON.

        Parameters
        ----------
        record : logging.LogRecord
            Record to write.

        Returns
        -------
        str
            One line of JSON.

        Examples
        --------
        >>> record = logging.LogRecord("app", logging.INFO, "app.py", 1, "ready", None, None)
        >>> json.loads(JsonLogFormatter().format(record=record))["message"]
        'ready'
        """
        payload = {
            "timestamp": datetime.now(UTC).isoformat().replace("+00:00", "Z"),
            "level": record.levelname,
            "logger": record.name,
            "message": record.getMessage(),
            "service": getattr(record, "service", os.getenv("SERVICE_NAME", "backend")),
            "environment": os.getenv("OBSERVABILITY_ENV", "unknown"),
        }
        if record.exc_info:
            payload["exception"] = self.formatException(record.exc_info)
        return json.dumps(payload, ensure_ascii=False)
