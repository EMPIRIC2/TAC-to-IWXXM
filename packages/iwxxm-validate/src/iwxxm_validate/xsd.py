"""XSD validation against vendored IWXXM schemas (F2 extract; D-S008-T21-sch)."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Any

import lxml.etree as _lxml_etree

from iwxxm_validate.models import Issue
from iwxxm_validate.paths import repo_root, vendor_iwxxm_root, version_dir, xsd_path

_XSD_LAYER_DEFAULT = "xsd"

# lxml ships without complete type stubs; bind as Any for strict basedpyright.
etree: Any = _lxml_etree


# Remote schema locations the IWXXM XSDs import, and the folder under
# ``externalSchema`` that holds a local copy (see ``catalog.template.xml``).
_REMOTE_PREFIXES: tuple[tuple[str, str], ...] = (
    ("http://schemas.opengis.net/", "schemas.opengis.net/"),
    ("http://schemas.wmo.int/", "schemas.wmo.int/"),
    ("http://www.aixm.aero/schema/", "aero/aixm/"),
    ("http://www.w3.org/", "org/w3c/"),
)
_IWXXM_REMOTE = "http://schemas.wmo.int/iwxxm/"


def _external_roots() -> list[Path]:
    """
    Return the folders that hold local copies of the imported schemas.

    Returns
    -------
    list[Path]
        Existing ``externalSchema`` folders, best first.
    """
    candidates = [
        vendor_iwxxm_root() / "externalSchema",
        repo_root() / "vendor" / "schemas" / "iwxxm-translation" / "externalSchema",
    ]
    return [path for path in candidates if path.is_dir()]


def local_schema_path(url: str, entry_dir: Path) -> Path | None:
    """
    Map a remote schema location to its local copy.

    Parameters
    ----------
    url : str
        Location an XSD imports or includes.
    entry_dir : Path
        Folder of the XSD that validation starts from.

    Returns
    -------
    Path or None
        Local file, or ``None`` when the location is not a known remote one
        or no copy exists.

    Examples
    --------
    >>> from pathlib import Path
    >>> local_schema_path("common.xsd", Path(".")) is None
    True
    """
    if url.startswith(_IWXXM_REMOTE):
        # http://schemas.wmo.int/iwxxm/<version>/<file> is the pin being validated.
        version, _, name = url[len(_IWXXM_REMOTE) :].partition("/")
        if not name:
            return None
        if (entry_dir / name).is_file():
            return entry_dir / name
        try:
            local = version_dir(version) / "IWXXM" / name
        except FileNotFoundError:
            return None
        return local if local.is_file() else None
    for prefix, folder in _REMOTE_PREFIXES:
        if url.startswith(prefix):
            rest = folder + url[len(prefix) :]
            for root in _external_roots():
                local = root / rest
                if local.is_file():
                    return local
            return None
    return None


class _LocalSchemaResolver(etree.Resolver):  # type: ignore[misc]
    """Serve imported schemas from local copies; never from the network."""

    def __init__(self, entry_dir: Path) -> None:
        """
        Remember where the pinned IWXXM schema lives.

        Parameters
        ----------
        entry_dir : Path
            Folder of the XSD that validation starts from.
        """
        super().__init__()  # pyright: ignore[reportUnknownMemberType]  # lxml has no stubs
        self._entry_dir = entry_dir

    def resolve(self, url: str, _pubid: str, context: Any) -> Any:
        """
        Resolve one schema location.

        Parameters
        ----------
        url : str
            Schema location.
        _pubid : str
            Public id (unused).
        context : Any
            lxml resolver context.

        Returns
        -------
        Any
            lxml input source, or ``None`` for lxml's default file lookup.
        """
        local = local_schema_path(url, self._entry_dir)
        if local is None:
            return None
        return self.resolve_filename(str(local), context)


def _schema_entry(path: Path) -> Path:
    """
    Return the XSD to compile for ``path``.

    ``iwxxm-collect.xsd`` covers both single reports and bulletins
    (``collect:MeteorologicalBulletin``), so it replaces ``iwxxm.xsd``.

    Parameters
    ----------
    path : Path
        Requested XSD.

    Returns
    -------
    Path
        XSD to compile.
    """
    collect = path.with_name("iwxxm-collect.xsd")
    if path.name == "iwxxm.xsd" and collect.is_file():
        return collect
    return path


@lru_cache(maxsize=16)
def _compile_schema(iwxxm_version: str) -> Any:
    """
    Compile the IWXXM XSD of a release, reading imported schemas from local copies.

    Parameters
    ----------
    iwxxm_version : str
        IWXXM release line.

    Returns
    -------
    Any
        Compiled ``lxml`` schema.
    """
    path = _schema_entry(xsd_path(iwxxm_version).resolve())
    parser = etree.XMLParser(no_network=True)
    parser.resolvers.add(_LocalSchemaResolver(path.parent))
    return etree.XMLSchema(etree.parse(str(path), parser))


def _validate_against_schema(xml_content: str, schema: Any) -> list[Issue]:
    """
    Internal helper ``_validate_against_schema``.

    Parameters
    ----------
    xml_content : object
        Argument ``xml_content``.
    schema : object
        Argument ``schema``.

    Returns
    -------
    object
        Return value.
    """
    try:
        xml_doc = etree.fromstring(xml_content.encode("utf-8"))
    except etree.XMLSyntaxError as exc:
        return [
            Issue(
                severity="error",
                code="XML_SYNTAX_ERROR",
                message=f"XML parsing failed: {exc}",
                layer=_XSD_LAYER_DEFAULT,
                location=f"line {getattr(exc, 'lineno', '?')}",
            )
        ]

    try:
        ok = bool(schema.validate(xml_doc))
    except Exception as exc:
        return [
            Issue(
                severity="error",
                code="XSD_VALIDATE_ERROR",
                message=f"XSD validation error: {exc}",
                layer=_XSD_LAYER_DEFAULT,
            )
        ]

    if ok:
        return []

    issues: list[Issue] = [
        Issue(
            severity="error",
            code="XSD_VALIDATION_ERROR",
            message=str(err.message),
            layer=_XSD_LAYER_DEFAULT,
            location=f"line {err.line}, column {err.column}",
        )
        for err in schema.error_log
    ]
    if not issues:
        issues.append(
            Issue(
                severity="error",
                code="XSD_VALIDATION_ERROR",
                message="XSD validation failed with no error log details",
                layer=_XSD_LAYER_DEFAULT,
            )
        )
    return issues


def validate_xsd(xml_content: str, iwxxm_version: str) -> list[Issue]:
    """
    Validate IWXXM XML against the vendored XSD.

    Parameters
    ----------
    xml_content : str
        XML document text.
    iwxxm_version : str
        IWXXM release line.

    Returns
    -------
    list[Issue]
        Empty on success; otherwise schema / parse findings.
    """
    try:
        schema = _compile_schema(iwxxm_version)
    except FileNotFoundError as exc:
        return [
            Issue(
                severity="error",
                code="SCHEMA_NOT_AVAILABLE",
                message=str(exc),
                layer=_XSD_LAYER_DEFAULT,
            )
        ]
    except etree.XMLSchemaParseError as exc:
        return [
            Issue(
                severity="error",
                code="SCHEMA_PARSE_ERROR",
                message=f"Failed to parse XSD schema: {exc}",
                layer=_XSD_LAYER_DEFAULT,
            )
        ]
    except Exception as exc:
        return [
            Issue(
                severity="error",
                code="SCHEMA_NOT_AVAILABLE",
                message=f"Schema version {iwxxm_version} not available: {exc}",
                layer=_XSD_LAYER_DEFAULT,
            )
        ]

    return _validate_against_schema(xml_content, schema)


def clear_xsd_cache() -> None:
    """
    Clear compiled XSD cache (tests).
    """
    _compile_schema.cache_clear()


__all__ = ["clear_xsd_cache", "validate_xsd"]
