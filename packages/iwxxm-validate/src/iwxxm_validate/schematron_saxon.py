"""Full XSLT2 Schematron on SaxonC-HE (``saxonche``) with the SchXslt compiler.

The official IWXXM rules use ``queryBinding="xslt2"``. SchXslt (vendored under
``data/schxslt``) turns ``iwxxm.sch`` into XSLT; SaxonC-HE runs it and returns
SVRL. Every rule is evaluated. Code lists that the rules read with
``document()`` come from local files only.

[Corpus: product §F2] [Corpus: product §F13] [Corpus: tech-spec]
"""

from __future__ import annotations

import importlib.util
import re
from functools import lru_cache
from pathlib import Path
from typing import Any

import lxml.etree as _lxml_etree

from iwxxm_validate.models import Issue
from iwxxm_validate.paths import schematron_path, version_dir

etree: Any = _lxml_etree

_LAYER = "schematron"
_PIPELINE = Path(__file__).resolve().parent / "data" / "schxslt" / "2.0" / "pipeline-for-svrl.xsl"
_SVRL = "{http://purl.oclc.org/dsdl/svrl}"
_SCH = "{http://purl.oclc.org/dsdl/schematron}"
_DOCUMENT_CALL = re.compile(r"document\(\s*'([^']+)'\s*\)")
_QNAME_NAMESPACE = re.compile(r"Q\{[^}]*\}")
_ALLOWED_PROTOCOLS = "http://saxon.sf.net/feature/allowedProtocols"
# Releases that ship code-list RDF files beside ``iwxxm.sch``, oldest first. A release
# with no file of its own (3.0.0) reads the oldest later copy, so IWXXM 3.0.0 is checked
# against the 2021-2 code lists. Owner decision 2026-12-21: "Use 2021-2 lists" (D-035).
_CODELIST_PINS: tuple[str, ...] = ("2021-2", "2023-1", "2025-2")


def saxon_available() -> bool:
    """
    Return True when the ``saxonche`` package is installed.

    Returns
    -------
    bool
        True when ``saxonche`` can be imported.
    """
    return importlib.util.find_spec("saxonche") is not None


@lru_cache(maxsize=1)
def _processor() -> Any:
    """
    Return the one SaxonC-HE processor for this process.

    The processor reads ``file:`` addresses only, so no rule and no input file
    can make it open a network address.

    Returns
    -------
    Any
        ``saxonche.PySaxonProcessor`` (open-source edition).
    """
    from saxonche import PySaxonProcessor  # noqa: PLC0415 - optional at import time

    processor = PySaxonProcessor(license=False)
    processor.set_configuration_property(_ALLOWED_PROTOCOLS, "file")
    return processor


def _codelist_file(name: str, iwxxm_version: str) -> Path | None:
    """
    Find the local copy of one code-list file.

    Parameters
    ----------
    name : str
        File name from a ``document('...')`` call in the rules.
    iwxxm_version : str
        IWXXM release line.

    Returns
    -------
    Path or None
        Local file, or ``None`` when no release has it.
    """
    for pin in (iwxxm_version, *_CODELIST_PINS):
        try:
            candidate = version_dir(pin) / "IWXXM" / "rule" / Path(name).name
        except FileNotFoundError:
            continue
        if candidate.is_file():
            return candidate
    return None


def _localise_rules(sch_path: Path, iwxxm_version: str) -> tuple[str, tuple[str, ...]]:
    """
    Point every ``document()`` call in the rules at a local file.

    A check that reads a code list with no local copy is removed and returned,
    so the caller can report it as not evaluated.

    Parameters
    ----------
    sch_path : Path
        ``iwxxm.sch`` for the release.
    iwxxm_version : str
        IWXXM release line.

    Returns
    -------
    tuple[str, tuple[str, ...]]
        Rules text for the compiler, and one message for each removed check.
    """
    tree = etree.parse(str(sch_path), etree.XMLParser(resolve_entities=False, no_network=True))
    removed: list[str] = []
    for check in list(tree.iter(f"{_SCH}assert", f"{_SCH}report")):
        test = str(check.get("test", ""))
        names = _DOCUMENT_CALL.findall(test)
        found = {name: _codelist_file(name, iwxxm_version) for name in names}
        local = {name: path.as_uri() for name, path in found.items() if path is not None}
        missing = [name for name in names if name not in local]
        if missing:
            pattern = next(check.iterancestors(f"{_SCH}pattern"))
            removed.append(f"{pattern.get('id', 'rule')}: not evaluated, no local copy of code list {missing[0]}")
            check.getparent().remove(check)
            continue
        check.set("test", _DOCUMENT_CALL.sub(lambda match: f"document('{local[match.group(1)]}')", test))
    return etree.tostring(tree, encoding="unicode"), tuple(removed)


@lru_cache(maxsize=16)
def _compiled_rules(iwxxm_version: str) -> tuple[Any, tuple[str, ...]]:
    """
    Compile the rules of one release to a Saxon executable (once per process).

    Parameters
    ----------
    iwxxm_version : str
        IWXXM release line.

    Returns
    -------
    tuple[Any, tuple[str, ...]]
        Saxon executable, and messages for checks that could not be compiled in.
    """
    rules, removed = _localise_rules(schematron_path(iwxxm_version), iwxxm_version)
    processor = _processor()
    xslt = processor.new_xslt30_processor()
    pipeline = xslt.compile_stylesheet(stylesheet_file=str(_PIPELINE))
    stylesheet = pipeline.transform_to_string(xdm_node=processor.parse_xml(xml_text=rules))
    return xslt.compile_stylesheet(stylesheet_text=stylesheet), removed


def _issues_from_svrl(svrl: str) -> list[Issue]:
    """
    Convert an SVRL report to issues.

    The issue code is the id of the pattern that holds the failed check, the
    same code the Rust engine gives.

    Parameters
    ----------
    svrl : str
        SVRL document from the compiled rules.

    Returns
    -------
    list[Issue]
        One error for each failed assert, one warning for each report.
    """
    issues: list[Issue] = []
    pattern_id = "SCHEMATRON_ASSERT"
    for node in etree.fromstring(svrl.encode("utf-8")):
        if node.tag == f"{_SVRL}active-pattern":
            pattern_id = str(node.get("id") or "SCHEMATRON_ASSERT")
            continue
        failed = node.tag == f"{_SVRL}failed-assert"
        if not failed and node.tag != f"{_SVRL}successful-report":
            continue
        text = node.find(f"{_SVRL}text")
        message = " ".join("".join(text.itertext()).split()) if text is not None else ""
        issues.append(
            Issue(
                severity="error" if failed else "warning",
                code=pattern_id if failed else "SCHEMATRON_REPORT",
                message=message or "Schematron assert failed",
                layer=_LAYER,
                location=_QNAME_NAMESPACE.sub("", str(node.get("location") or "")) or None,
            )
        )
    return issues


def validate_schematron_saxon(xml_content: str, iwxxm_version: str) -> list[Issue]:
    """
    Validate IWXXM XML against the official Schematron rules on SaxonC-HE.

    Parameters
    ----------
    xml_content : str
        XML text.
    iwxxm_version : str
        IWXXM release line.

    Returns
    -------
    list[Issue]
        Failed asserts as errors. A check that could not run is a
        ``SCHEMATRON_XPATH_UNSUPPORTED`` warning. An engine failure is a
        ``SCHEMATRON_VALIDATE_ERROR`` error, never a pass.
    """
    try:
        # lxml reads the file first: it resolves no entity and opens no address.
        # The root is written back without its DOCTYPE before Saxon reads it.
        root = etree.fromstring(
            xml_content.encode("utf-8"),
            etree.XMLParser(resolve_entities=False, no_network=True, load_dtd=False),
        )
    except etree.XMLSyntaxError as exc:
        return [
            Issue(
                severity="error",
                code="XML_SYNTAX_ERROR",
                message=f"XML parsing failed: {exc}",
                layer=_LAYER,
                location=f"line {getattr(exc, 'lineno', '?')}",
            )
        ]
    try:
        executable, removed = _compiled_rules(iwxxm_version)
    except FileNotFoundError as exc:
        return [Issue(severity="error", code="SCHEMATRON_NOT_FOUND", message=str(exc), layer=_LAYER)]
    except Exception as exc:  # noqa: BLE001 - any compiler failure must reject, not pass
        return [
            Issue(
                severity="error",
                code="SCHEMATRON_COMPILE_ERROR",
                message=f"Failed to compile Schematron: {exc}",
                layer=_LAYER,
            )
        ]
    try:
        document = _processor().parse_xml(xml_text=etree.tostring(root, encoding="unicode"))
        svrl = executable.transform_to_string(xdm_node=document)
        issues = _issues_from_svrl(svrl)
    except Exception as exc:  # noqa: BLE001 - any engine failure must reject, not pass
        return [
            Issue(
                severity="error",
                code="SCHEMATRON_VALIDATE_ERROR",
                message=f"Schematron validation error: {exc}",
                layer=_LAYER,
            )
        ]
    issues.extend(
        Issue(severity="warning", code="SCHEMATRON_XPATH_UNSUPPORTED", message=message, layer=_LAYER)
        for message in removed
    )
    return issues


def clear_saxon_cache() -> None:
    """
    Drop compiled rules (tests and path changes).
    """
    _compiled_rules.cache_clear()


__all__ = ["clear_saxon_cache", "saxon_available", "validate_schematron_saxon"]
