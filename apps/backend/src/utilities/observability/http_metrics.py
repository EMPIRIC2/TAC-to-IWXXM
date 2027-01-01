"""Measure HTTP requests and serve the metrics."""

from __future__ import annotations

import time
from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request
from fastapi.responses import Response
from prometheus_client import CONTENT_TYPE_LATEST, generate_latest

from .metrics import HTTP_REQUEST_DURATION_SECONDS, HTTP_REQUESTS_TOTAL


def install_fastapi_observability(app: FastAPI, service_name: str) -> None:
    """Count and time every request, and add the ``/metrics`` route.

    Parameters
    ----------
    app : FastAPI
        App that gets the metrics.
    service_name : str
        Value of the ``service`` label.

    Examples
    --------
    >>> app = FastAPI()
    >>> install_fastapi_observability(app=app, service_name="backend")
    >>> "/metrics" in [getattr(route, "path", "") for route in app.routes]
    True
    """

    @app.middleware("http")
    async def prometheus_http_metrics(
        request: Request,
        call_next: Callable[[Request], Awaitable[Response]],
    ) -> Response:
        """Count one request and record how long it took.

        Parameters
        ----------
        request : Request
            Request that came in.
        call_next : Callable[[Request], Awaitable[Response]]
            Runs the rest of the app.

        Returns
        -------
        Response
            Answer of the app, unchanged.
        """
        start = time.perf_counter()
        response = await call_next(request)
        duration_seconds = time.perf_counter() - start

        route = request.scope.get("route")
        endpoint = getattr(route, "path", request.url.path)
        status = f"{response.status_code}"

        HTTP_REQUESTS_TOTAL.labels(
            service=service_name,
            method=request.method,
            endpoint=endpoint,
            status=status,
        ).inc()

        HTTP_REQUEST_DURATION_SECONDS.labels(
            service=service_name,
            method=request.method,
            endpoint=endpoint,
        ).observe(duration_seconds)

        return response

    @app.get("/metrics", include_in_schema=False)
    async def metrics_endpoint() -> Response:
        """Return the metrics as text for Prometheus.

        Returns
        -------
        Response
            Metrics of this process.
        """
        data = generate_latest()
        return Response(content=data, media_type=CONTENT_TYPE_LATEST)
