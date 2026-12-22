"""XSD validation against vendored IWXXM schemas (F2 extract; D-S008-T21-sch)."""

from __future__ import annotations

import tempfile
from functools import lru_cache
from pathlib import Path
from typing import Any

import lxml.etree as _lxml_etree

from iwxxm_validate.models import Issue
from iwxxm_validate.paths import repo_root, us_catalog_path, vendor_iwxxm_root, version_dir, xsd_path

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


@lru_cache(maxsize=32)
def _compile_schema_file(xsd_file: str) -> Any:
    """
    Compile an XSD, reading imported schemas from local copies.

    Parameters
    ----------
    xsd_file : str
        Path of the XSD.

    Returns
    -------
    Any
        Compiled ``lxml`` schema.
    """
    path = _schema_entry(Path(xsd_file))
    parser = etree.XMLParser(no_network=True)
    parser.resolvers.add(_LocalSchemaResolver(path.parent))
    return etree.XMLSchema(etree.parse(str(path), parser))


_US_NAMESPACE = "http://www.weather.gov/iwxxm-us/3.0"
_XSD_NAMESPACE = "http://www.w3.org/2001/XMLSchema"


@lru_cache(maxsize=8)
def _us_entry_schema(iwxxm_xsd: str, us_dir: str) -> Path:
    """
    Write a schema that joins the IWXXM XSD and the IWXXM-US extension XSDs.

    IWXXM-US elements sit in their own namespace inside IWXXM extension
    points, so a strict check needs both sets of declarations.

    Parameters
    ----------
    iwxxm_xsd : str
        IWXXM XSD to import.
    us_dir : str
        Folder with the IWXXM-US ``*.xsd`` files.

    Returns
    -------
    Path
        Entry XSD in a temporary folder, next to the IWXXM-US include list.
    """
    out = Path(tempfile.mkdtemp(prefix="iwxxm-us-xsd-"))
    includes = "".join(
        f'<include schemaLocation="{path.resolve().as_uri()}"/>' for path in sorted(Path(us_dir).glob("*.xsd"))
    )
    (out / "iwxxm-us.xsd").write_text(
        f'<schema xmlns="{_XSD_NAMESPACE}" targetNamespace="{_US_NAMESPACE}" '
        f'elementFormDefault="qualified">{includes}</schema>',
        encoding="utf-8",
    )
    entry = out / "entry.xsd"
    iwxxm_ns = etree.parse(iwxxm_xsd).getroot().get("targetNamespace") or ""
    iwxxm_import = (
        f'<import namespace="{iwxxm_ns}" schemaLocation="{Path(iwxxm_xsd).as_uri()}"/>'
        if iwxxm_ns
        else f'<include schemaLocation="{Path(iwxxm_xsd).as_uri()}"/>'
    )
    entry.write_text(
        f'<schema xmlns="{_XSD_NAMESPACE}">{iwxxm_import}'
        f'<import namespace="{_US_NAMESPACE}" schemaLocation="iwxxm-us.xsd"/></schema>',
        encoding="utf-8",
    )
    return entry


@lru_cache(maxsize=16)
def _compile_schema(iwxxm_version: str, profile: str = "annex3") -> Any:
    """
    Compile the IWXXM XSD of a release.

    Parameters
    ----------
    iwxxm_version : str
        IWXXM release line.
    profile : str, optional
        ``iwxxm_us`` adds the IWXXM-US extension XSDs. By default ``'annex3'``.

    Returns
    -------
    Any
        Compiled ``lxml`` schema.
    """
    path = _schema_entry(xsd_path(iwxxm_version).resolve())
    us_catalog = us_catalog_path() if profile == "iwxxm_us" else None
    if us_catalog is not None:
        path = _us_entry_schema(str(path), str(us_catalog.parent.resolve()))
    return _compile_schema_file(str(path))


def _validate_against_schema(
    xml_content: str,
    schema: Any,
    *,
    layer: str,
    schema_label: str,
) -> list[Issue]:
    """
    Internal helper ``_validate_against_schema``.

    Parameters
    ----------
    xml_content : object
        Argument ``xml_content``.
    schema : object
        Argument ``schema``.
    layer : object
        Argument ``layer``.
    schema_label : object
        Argument ``schema_label``.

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
                layer=layer,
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
                layer=layer,
            )
        ]

    if ok:
        return []

    issues: list[Issue] = [
        Issue(
            severity="error",
            code="XSD_VALIDATION_ERROR",
            message=str(err.message),
            layer=layer,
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
                layer=layer,
            )
        )
    return issues


def validate_xsd_at_path(
    xml_content: str,
    xsd_file: Path | str,
    *,
    layer: str = _XSD_LAYER_DEFAULT,
) -> list[Issue]:
    """
    Validate XML against an explicit XSD file path.

    Parameters
    ----------
    xml_content : str
        XML document text.
    xsd_file : Path or str
        Absolute or relative path to the XSD schema file.
    layer : str, optional
        Issue ``layer`` / stage id for findings (e.g. ``ca_xsd``). By default ``_XSD_LAYER_DEFAULT``.

    Returns
    -------
    list[Issue]
        Empty on success; otherwise schema / parse findings.
    """
    path = Path(xsd_file)
    if not path.is_file():
        return [
            Issue(
                severity="error",
                code="SCHEMA_NOT_AVAILABLE",
                message=f"XSD not found at {path}",
                layer=layer,
            )
        ]
    try:
        schema = _compile_schema_file(str(path.resolve()))
    except etree.XMLSchemaParseError as exc:
        return [
            Issue(
                severity="error",
                code="SCHEMA_PARSE_ERROR",
                message=f"Failed to parse XSD schema: {exc}",
                layer=layer,
            )
        ]
    except Exception as exc:
        return [
            Issue(
                severity="error",
                code="SCHEMA_NOT_AVAILABLE",
                message=f"Schema at {path} not available: {exc}",
                layer=layer,
            )
        ]
    return _validate_against_schema(xml_content, schema, layer=layer, schema_label=str(path))


def validate_xsd(xml_content: str, iwxxm_version: str, *, profile: str = "annex3") -> list[Issue]:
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
        schema = _compile_schema(iwxxm_version, profile)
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

    return _validate_against_schema(
        xml_content,
        schema,
        layer=_XSD_LAYER_DEFAULT,
        schema_label=iwxxm_version,
    )


def clear_xsd_cache() -> None:
    """
    Clear compiled XSD cache (tests).
    """
    _compile_schema.cache_clear()
    _compile_schema_file.cache_clear()


__all__ = ["clear_xsd_cache", "validate_xsd", "validate_xsd_at_path"]
