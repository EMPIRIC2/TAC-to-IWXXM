"""Read-only lists: IWXXM versions, rule codes and code names.

[Corpus: api §versions §lint-issue-catalog §code-name-dictionary]
"""

from __future__ import annotations

from typing import Any, get_args

from fastapi import APIRouter, Response
from pydantic import BaseModel, Field
from tac_decoding import dictionary_facets, filter_dictionary_entries
from tac_validate.catalog_attribution import attribution_for
from tac_validate.issue_catalog_meta import classify_issue_type
from tac_validate.issue_registry import catalog_entries

from src.api_errors import api_error
from src.config.iwxxm_versions import get_version_config
from src.models.public_api import DEFAULT_IWXXM_VERSION, IwxxmVersion
from src.models.rule_catalog import LintIssueCatalogEntryModel, LintIssueCatalogResponse
from src.msgspec_http import msgspec_json_response
from src.services.iwxxm_validation_catalog import iwxxm_validation_catalog_rows
from src.services.rule_examples import example_fields, source_name

router = APIRouter(prefix="/api/v1", tags=["Catalogs"])


class IwxxmVersionItem(BaseModel):
    """
    One IWXXM version that the API writes and checks.

    Attributes
    ----------
    version : str
        Version id.
    name : str
        Full name.
    release_date : str
        Day of the release.
    """

    version: IwxxmVersion
    name: str
    release_date: str = Field(description="Day of the release (YYYY-MM-DD)")


class VersionsResponse(BaseModel):
    """
    Answer of ``GET /versions``.

    Attributes
    ----------
    default_version : str
        Version used when a request names none.
    supported_versions : list[IwxxmVersionItem]
        Versions, newest first.
    """

    default_version: IwxxmVersion = Field(description="Version used when a request names none")
    supported_versions: list[IwxxmVersionItem] = Field(description="Versions, newest first")


@router.get("/versions", response_model=VersionsResponse, summary="IWXXM versions")
def get_supported_versions() -> VersionsResponse:
    """
    List the IWXXM versions that the API writes and checks.

    Returns
    -------
    VersionsResponse
        Default version and all versions.
    """
    items: list[IwxxmVersionItem] = []
    for version in get_args(IwxxmVersion):
        config = get_version_config(version)
        items.append(IwxxmVersionItem(version=version, name=config["name"], release_date=config["release_date"]))
    return VersionsResponse(default_version=DEFAULT_IWXXM_VERSION, supported_versions=items)


@router.get("/lint-issue-catalog", response_model=LintIssueCatalogResponse, summary="Rule codes")
def lint_issue_catalog() -> Response:
    """
    List every code that convert, lint-tac and validate can return, with its source.

    Returns
    -------
    Response
        TAC rules (family ``lint``), then conversion and IWXXM rules (family ``iwxxm``).
    """
    issues = [
        LintIssueCatalogEntryModel.model_validate(
            {
                **attribution_for(spec.code),
                "family": "lint",
                "code": spec.code,
                "severity": spec.severity,
                "message_template": spec.message_template,
                "product": spec.product,
                "tags": list(spec.tags),
                "issue_type": classify_issue_type(code=spec.code, tags=spec.tags, family="lint"),
                "source_name": source_name(attribution_for(spec.code).get("source_id")),
                **example_fields(spec.code),
            }
        )
        for spec in catalog_entries()
    ]
    issues += [
        LintIssueCatalogEntryModel.model_validate({**row, "source_name": source_name(row.get("source_id"))})
        for row in iwxxm_validation_catalog_rows()
    ]
    return msgspec_json_response(LintIssueCatalogResponse(issues=issues))


class CodeNameDictionaryItem(BaseModel):
    """
    One code-name dictionary row (Decoding glossary deepen).

    Attributes
    ----------
    id : str
        Stable row id (uppercase TAC code).
    code : str
        TAC code name.
    meaning : str
        Plain-language meaning.
    products : list[str]
        Product tags.
    countries : list[str]
        Country tags (``INTL`` for international).
    wmo_amendment : str | None
        WMO amendment or edition label when known.
    """

    id: str
    code: str
    meaning: str = ""
    products: list[str] = Field(default_factory=list)
    countries: list[str] = Field(default_factory=list)
    wmo_amendment: str | None = None


class CodeNameDictionaryFacets(BaseModel):
    """
    Facet values for dictionary filters.

    Attributes
    ----------
    products : list[str]
        Known product tags.
    countries : list[str]
        Known country tags.
    wmo_amendments : list[str]
        Known amendment labels.
    """

    products: list[str] = Field(default_factory=list)
    countries: list[str] = Field(default_factory=list)
    wmo_amendments: list[str] = Field(default_factory=list)


class CodeNameDictionaryResponse(BaseModel):
    """
    Response for GET /code-name-dictionary.

    Attributes
    ----------
    items : list[CodeNameDictionaryItem]
        Filtered rows.
    facets : CodeNameDictionaryFacets
        Facets from the full dictionary (not the filtered subset).
    """

    items: list[CodeNameDictionaryItem]
    facets: CodeNameDictionaryFacets


@router.get("/code-name-dictionary", response_model=CodeNameDictionaryResponse, summary="Code names")
def get_code_name_dictionary() -> CodeNameDictionaryResponse:
    """
    List the WMO and ICAO codes with their meaning.

    Returns
    -------
    CodeNameDictionaryResponse
        Codes, and the products, countries and amendments they belong to.

    Raises
    ------
    HTTPException
        500 when the list cannot be read.
    """
    try:
        rows: list[dict[str, Any]] = filter_dictionary_entries()
        facets = dictionary_facets()
    except (OSError, TypeError, ValueError, RuntimeError) as exc:
        message = "The code names are not available at the moment."
        raise api_error(500, "code_names_unavailable", message, "Try again later.") from exc
    return CodeNameDictionaryResponse(
        items=[CodeNameDictionaryItem.model_validate(row) for row in rows],
        facets=CodeNameDictionaryFacets.model_validate(facets),
    )
