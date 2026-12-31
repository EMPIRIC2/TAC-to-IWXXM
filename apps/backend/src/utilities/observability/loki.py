"""Send log records to a Loki server."""

from __future__ import annotations

import contextlib
import logging
import os
import queue
import threading
import time
from collections import defaultdict
from typing import Any


class LokiHandler(logging.Handler):
    """Sends log records to Loki in batches from its own thread.

    Attributes
    ----------
    service_name : str
        Value of the ``service`` label.
    push_url : str
        Address of Loki. When it is empty, nothing is sent.
    batch_size : int
        Records in one request.
    flush_interval : float
        Seconds before a smaller batch is sent.
    """

    def __init__(self, service_name: str) -> None:
        """Read the ``LOKI_*`` settings from the environment and start the thread.

        Parameters
        ----------
        service_name : str
            Value of the ``service`` label.
        """
        super().__init__()
        self.service_name = service_name
        self.push_url = os.getenv("LOKI_PUSH_URL", "").strip()
        self.username = os.getenv("LOKI_USERNAME", "").strip()
        self.password = os.getenv("LOKI_PASSWORD", "").strip()
        self.environment = os.getenv("OBSERVABILITY_ENV", "unknown")
        self.timeout = float(os.getenv("LOKI_TIMEOUT_SECONDS", "2.5"))
        self.batch_size = max(int(os.getenv("LOKI_BATCH_SIZE", "50")), 1)
        self.flush_interval = max(float(os.getenv("LOKI_FLUSH_INTERVAL_SECONDS", "1.0")), 0.1)
        self.queue_maxsize = max(int(os.getenv("LOKI_QUEUE_MAXSIZE", "1000")), 1)

        min_level_name = os.getenv("LOKI_MIN_LEVEL", "").upper().strip()
        self.min_level = getattr(logging, min_level_name, logging.NOTSET) if min_level_name else logging.NOTSET

        self._requests = None
        self._session = None
        if self.push_url:
            try:
                import requests as _requests  # type: ignore[import-untyped]

                self._requests = _requests
                self._session = _requests.Session()
            except Exception:
                self.push_url = ""

        self._queue: queue.Queue[dict[str, Any]] = queue.Queue(maxsize=self.queue_maxsize)
        self._stop_event = threading.Event()
        self._worker = threading.Thread(
            target=self._worker_loop,
            name=f"LokiHandlerWorker-{service_name}",
            daemon=True,
        )
        self._worker.start()

    def emit(self, record: logging.LogRecord) -> None:
        """Put one record in the queue. A full queue drops it.

        Parameters
        ----------
        record : logging.LogRecord
            Record to send.
        """
        if not self.push_url or self._session is None:
            return
        if self.min_level and record.levelno < self.min_level:
            return

        try:
            entry = self._build_loki_entry(record)
            self._queue.put_nowait(entry)
        except queue.Full:
            return
        except Exception:
            self.handleError(record)

    def close(self) -> None:
        """Stop the thread and close the connection."""
        try:
            self._stop_event.set()
            if self._worker.is_alive():
                self._worker.join(timeout=self.timeout + self.flush_interval)
            if self._session is not None:
                self._session.close()
        finally:
            super().close()

    def _worker_loop(self) -> None:
        """Send batches until ``close`` is called, then send what is left."""
        if not self.push_url or self._session is None:
            return

        batch: list[dict[str, Any]] = []
        last_flush = time.monotonic()

        while not self._stop_event.is_set():
            remaining = max(self.flush_interval - (time.monotonic() - last_flush), 0.0)
            try:
                item = self._queue.get(timeout=remaining)
                batch.append(item)
                self._queue.task_done()
            except queue.Empty:
                pass

            now = time.monotonic()
            should_flush = bool(
                batch
                and (
                    len(batch) >= self.batch_size
                    or (now - last_flush) >= self.flush_interval
                    or self._stop_event.is_set()
                )
            )
            if should_flush:
                try:
                    self._send_batch(batch)
                except Exception:
                    pass
                finally:
                    batch.clear()
                    last_flush = now

        while not self._queue.empty():
            try:
                batch.append(self._queue.get_nowait())
                self._queue.task_done()
            except queue.Empty:
                break

            if len(batch) >= self.batch_size:
                try:
                    self._send_batch(batch)
                except Exception:
                    pass
                finally:
                    batch.clear()

        if batch:
            with contextlib.suppress(Exception):
                self._send_batch(batch)

    def _build_loki_entry(self, record: logging.LogRecord) -> dict[str, Any]:
        """Turn a record into the time, line, and labels that Loki needs.

        Parameters
        ----------
        record : logging.LogRecord
            Record to send.

        Returns
        -------
        dict[str, Any]
            Keys ``timestamp``, ``line``, and ``labels``.
        """
        ts_ns = str(int(record.created * 1_000_000_000))
        line = self.format(record)
        labels = {
            "service": getattr(record, "service", self.service_name),
            "environment": self.environment,
            "level": record.levelname.lower(),
            "logger": record.name,
        }
        return {"timestamp": ts_ns, "line": line, "labels": labels}

    def _send_batch(self, batch: list[dict[str, Any]]) -> None:
        """Send one batch, with entries of the same labels in one stream.

        Parameters
        ----------
        batch : list[dict[str, Any]]
            Entries of ``_build_loki_entry``.
        """
        if not batch or self._session is None:
            return

        streams_map: dict[tuple[tuple[str, str], ...], list[list[str]]] = defaultdict(list)
        for entry in batch:
            labels = entry["labels"]
            key = tuple(sorted(labels.items()))
            streams_map[key].append([entry["timestamp"], entry["line"]])

        streams = [
            {
                "stream": dict(label_items),
                "values": values,
            }
            for label_items, values in streams_map.items()
        ]
        payload = {"streams": streams}

        auth = (self.username, self.password) if self.username and self.password else None
        response = self._session.post(
            self.push_url,
            json=payload,
            timeout=self.timeout,
            auth=auth,
        )
        response.raise_for_status()
