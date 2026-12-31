"""Measure how long each step of a conversion takes. [Corpus: api §convert]"""

from __future__ import annotations

import time
from collections.abc import Generator
from contextlib import contextmanager

from src.utilities.observability import get_or_create_histogram

_STEP_SECONDS = get_or_create_histogram(
    name="conversion_step_duration_seconds",
    documentation="Time of each step of a conversion in seconds",
    labelnames=["step"],
)


class StepTimes:
    """
    Times of the steps of one request.

    Attributes
    ----------
    _seconds :
        Total time of each step, in the order in which the steps ran first.
    """

    def __init__(self) -> None:
        """Start without steps."""
        self._seconds: dict[str, float] = {}

    @contextmanager
    def step(self, name: str) -> Generator[None]:
        """
        Measure one step, also when it fails.

        Parameters
        ----------
        name : str
            Name of the step. A step that runs again adds to its time.

        Returns
        -------
        Generator[None]
            Context in which the step runs.
        """
        started = time.perf_counter()
        try:
            yield
        finally:
            seconds = time.perf_counter() - started
            self._seconds[name] = self._seconds.get(name, 0.0) + seconds
            _STEP_SECONDS.labels(step=name).observe(seconds)

    def header(self) -> str:
        """
        Write the times as the value of a ``Server-Timing`` header.

        Returns
        -------
        str
            One entry per step in milliseconds, like ``lint;dur=4, convert;dur=12``.
        """
        return ", ".join(f"{name};dur={seconds * 1000:.0f}" for name, seconds in self._seconds.items())
