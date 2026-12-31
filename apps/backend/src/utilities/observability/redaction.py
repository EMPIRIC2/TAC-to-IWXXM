"""Keep sign-in tokens out of the logs."""

from __future__ import annotations

import logging
import re

_JWT_RE = re.compile(r"eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+")

_AUTH_RE = re.compile(r"(?i)(authorization\s*[:=]\s*)(\S+)")

_filters_installed = False


class SecretRedactFilter(logging.Filter):
    """Removes sign-in tokens and Authorization values from log messages.

    Attributes
    ----------
    name : str
        Not used. The filter applies to every logger.
    """

    def filter(self, record: logging.LogRecord) -> bool:
        """Replace the secrets in one record. The record is always kept.

        Parameters
        ----------
        record : logging.LogRecord
            Record to clean.

        Returns
        -------
        bool
            Always True.

        Examples
        --------
        >>> record = logging.LogRecord("app", logging.INFO, "app.py", 1, "Authorization: abc", None, None)
        >>> SecretRedactFilter().filter(record=record), record.msg
        (True, 'Authorization: [REDACTED]')
        """
        try:
            message = record.getMessage()
        except Exception:
            return True
        if "eyJ" not in message and "authorization" not in message.lower():
            return True
        redacted = _AUTH_RE.sub(r"\1[REDACTED]", _JWT_RE.sub("[REDACTED_JWT]", message))
        record.msg = redacted
        record.args = ()
        return True


def ensure_request_log_filters() -> None:
    """Add the secret filter to the loggers of the app. A second call does nothing.

    Examples
    --------
    >>> ensure_request_log_filters()
    >>> any(isinstance(item, SecretRedactFilter) for item in logging.getLogger("src").filters)
    True
    """
    global _filters_installed
    if _filters_installed:
        return
    redact_filter = SecretRedactFilter()
    names = ("", "src", "src.api", "tac2iwxxm", "tac_validate", "iwxxm_validate")
    for name in names:
        target = logging.getLogger(name)
        target.addFilter(redact_filter)
    _filters_installed = True
