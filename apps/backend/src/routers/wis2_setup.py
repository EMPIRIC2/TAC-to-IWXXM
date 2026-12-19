"""WIS2 setup routes (FR-097) [Corpus: api] [Corpus: dissemination-posture §4, §5].

Read, change and delete the caller's WIS2 setup: centre details, what to
publish and the catalogue text. The app does not connect to a WIS2 node and
does not collect WIS2 credentials; a body with ``username``, ``password``,
``token`` or ``credentials`` is refused with 422. WIS2 is a supplementary
channel; AMHS is the official route for IWXXM.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, Response, status

from ..schemas.wis2_setup import Wis2SetupPatch
from ..services import wis2_setup_store as setup
from .dissemination_prep import SMALL_BODY, Claims, Db, body_limit, user_id

router = APIRouter(prefix="/api/v1/wis2-setup", tags=["WIS2 setup"])


@router.get("")
def get_setup(claims: Claims, engine: Db) -> dict[str, object]:
    """Return the caller's setup, or the defaults when none is saved.

    Parameters
    ----------
    claims : dict[str, Any]
        Verified claims.
    engine : Engine
        Database.

    Returns
    -------
    dict[str, object]
        Setup with topics, steps and warnings.
    """
    return setup.view(setup.load(engine, user_id(claims)))


@router.patch("", dependencies=[Depends(body_limit(SMALL_BODY))])
def patch_setup(body: Wis2SetupPatch, claims: Claims, engine: Db) -> dict[str, object]:
    """Change the caller's setup (omitted keys keep their value).

    Parameters
    ----------
    body : Wis2SetupPatch
        Fields to change.
    claims : dict[str, Any]
        Verified claims.
    engine : Engine
        Database.

    Returns
    -------
    dict[str, object]
        Stored setup with topics, steps and warnings.
    """
    changes = body.model_dump(mode="json", include=body.model_fields_set, exclude_none=True)
    return setup.view(setup.save(engine, user_id(claims), changes))


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
def delete_setup(claims: Claims, engine: Db) -> Response:
    """Delete the caller's setup.

    Parameters
    ----------
    claims : dict[str, Any]
        Verified claims.
    engine : Engine
        Database.

    Returns
    -------
    Response
        Empty 204.
    """
    setup.remove(engine, user_id(claims))
    return Response(status_code=status.HTTP_204_NO_CONTENT)


__all__ = ["router"]
