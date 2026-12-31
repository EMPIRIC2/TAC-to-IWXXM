"""Error for a report that cannot be converted."""

from __future__ import annotations


class ConvertError(ValueError):
    """
    Fatal conversion failure.

    Parameters
    ----------
    message : str
        Human-readable description.
    """

    def __init__(self, message: str) -> None:
        """
        Store ``message``.

        Parameters
        ----------
        message : str
            Human-readable message.
        """
        super().__init__(message)


__all__ = ["ConvertError"]
