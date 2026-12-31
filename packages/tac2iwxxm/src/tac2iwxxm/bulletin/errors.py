"""Error for a bulletin that cannot be split."""

from __future__ import annotations


class BulletinSplitError(ValueError):
    """
    Bulletin or AHL could not be parsed.

    Parameters
    ----------
    code : str
        Machine-readable error (``bulletin_split_failed``, ``empty_bulletin``,
        or ``invalid_bbb``).

    message : str
        Human-readable description.
    """

    def __init__(self, code: str, message: str) -> None:
        """
        Store ``code`` and ``message``.

        Parameters
        ----------
        code : str
            Machine-readable error code.

        message : str
            Human-readable message.
        """
        self.code = code
        self.message = message
        super().__init__(message)


__all__ = ["BulletinSplitError"]
