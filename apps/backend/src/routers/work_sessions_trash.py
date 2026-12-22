"""Work-session trash, export and import routes (FR-088, FR-089).

Mounted on ``/api/v1/work-sessions`` before the ``/{session_id}`` routes so
that ``/trash``, ``/export`` and ``/import`` are not read as session ids.

[Corpus: api §Work sessions] [Corpus: fr FR-088 FR-089] (session brief TR-12)
"""

from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import ValidationError

from ..models.work_session_transfer import (
    MAX_IMPORT_BYTES,
    WorkSessionExport,
    WorkSessionImport,
    WorkSessionImportResult,
    WorkSessionTrashEmptied,
)
from ..services.work_session_trash import WorkSessionTrash
from ..utilities.security import verify_supabase_token

router = APIRouter()


def work_session_trash(user: dict[str, Any] = Depends(verify_supabase_token)) -> WorkSessionTrash:
    """
    Owner-scoped trash service from the verified JWT subject.

    Parameters
    ----------
    user : dict[str, Any]
        Verified token claims.

    Returns
    -------
    WorkSessionTrash
        Service for this operator.
    """
    return WorkSessionTrash(str(user.get("sub") or user.get("user_id")))


@router.delete("/trash", response_model=WorkSessionTrashEmptied)
def empty_work_session_trash(service: WorkSessionTrash = Depends(work_session_trash)) -> WorkSessionTrashEmptied:
    """
    Delete the operator's trashed sessions for good.

    Parameters
    ----------
    service : WorkSessionTrash
        Owner-scoped service.

    Returns
    -------
    WorkSessionTrashEmptied
        How many sessions were deleted.
    """
    return WorkSessionTrashEmptied(purged=service.empty_trash())


@router.get("/export", response_model=WorkSessionExport)
def export_work_sessions(service: WorkSessionTrash = Depends(work_session_trash)) -> WorkSessionExport:
    """
    Every session of the operator, trash included, in the history file format.

    Parameters
    ----------
    service : WorkSessionTrash
        Owner-scoped service.

    Returns
    -------
    WorkSessionExport
        Export document.
    """
    return service.export_doc()


@router.post(
    "/import",
    response_model=WorkSessionImportResult,
    responses={
        413: {"description": "Import file is larger than 5 MB"},
        422: {"description": "Not a history file, or a session in it is not valid"},
    },
    openapi_extra={
        "requestBody": {
            "required": True,
            "content": {
                "application/json": {
                    "schema": {
                        "type": "object",
                        "required": ["schema", "sessions"],
                        "description": "History file: the GET /export document (schema tac-work-sessions-export-v1)",
                    }
                }
            },
        }
    },
)
async def import_work_sessions(
    request: Request,
    service: WorkSessionTrash = Depends(work_session_trash),
) -> WorkSessionImportResult:
    """
    Add the sessions of a history file as new sessions of the operator.

    The body is read with a size cap before it is parsed, so an oversized
    file is refused without being held whole in memory.

    Parameters
    ----------
    request : Request
        Raw request; the body is a history export document.
    service : WorkSessionTrash
        Owner-scoped service.

    Returns
    -------
    WorkSessionImportResult
        How many sessions were added.
    """
    doc = parse_import_body(await read_capped_body(request))
    return WorkSessionImportResult(imported=service.import_doc(doc))


async def read_capped_body(request: Request, limit: int = MAX_IMPORT_BYTES) -> bytes:
    """
    Read the request body, refusing it once it passes ``limit`` bytes.

    Parameters
    ----------
    request : Request
        Incoming request.
    limit : int
        Largest body in bytes.

    Returns
    -------
    bytes
        Body.

    Raises
    ------
    HTTPException
        413 when the body is larger than ``limit``.
    """
    declared = request.headers.get("content-length", "")
    if declared.isdigit() and int(declared) > limit:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, detail="Import file is larger than 5 MB")
    body = bytearray()
    async for chunk in request.stream():
        body.extend(chunk)
        if len(body) > limit:
            raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, detail="Import file is larger than 5 MB")
    return bytes(body)


def parse_import_body(body: bytes) -> WorkSessionImport:
    """
    Parse and validate a history file.

    Parameters
    ----------
    body : bytes
        Raw JSON body.

    Returns
    -------
    WorkSessionImport
        Validated document.

    Raises
    ------
    HTTPException
        422 when the body is not JSON or not a history file.
    """
    try:
        raw = json.loads(body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError, RecursionError) as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Import file is not JSON") from exc
    try:
        return WorkSessionImport.model_validate(raw)
    except ValidationError as exc:
        first = exc.errors()[0]
        where = ".".join(str(part) for part in first["loc"]) or "file"
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"Not a history file: {where}: {first['msg']}",
        ) from exc
