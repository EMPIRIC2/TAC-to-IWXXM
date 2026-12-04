"""NFR-01 — 4678 → AerodromePresentOrForecastWeather alias (backend parser).

[Corpus: product §F2] [Corpus: nfr]
"""

from __future__ import annotations

from pathlib import Path
from types import SimpleNamespace

from src.utilities.codelist_parser import CodeListParser


def _write_aerodrome_rdf(path: Path) -> None:
    path.write_text(
        """<?xml version="1.0"?>
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
         xmlns:skos="http://www.w3.org/2004/02/skos/core#">
  <skos:Concept rdf:about="http://codes.wmo.int/49-2/AerodromePresentOrForecastWeather/VCSH">
    <skos:prefLabel>VCSH</skos:prefLabel>
  </skos:Concept>
</rdf:RDF>
""",
        encoding="utf-8",
    )


def test_4678_alias_avoids_codelist_not_found(tmp_path: Path) -> None:
    """When Aerodrome RDF is loaded, href …/306/4678/VCSH must not emit CODELIST_NOT_FOUND."""
    _write_aerodrome_rdf(tmp_path / "codes.wmo.int-49-2-AerodromePresentOrForecastWeather.rdf")
    settings = SimpleNamespace(
        wmo_online_validation=False,
        wmo_validation_timeout=1,
        wmo_registry_cache_ttl=0,
        wmo_registry_url="https://codes.wmo.int",
    )
    parser = CodeListParser(tmp_path, settings=settings)
    parser._loaded = True
    parser._cache = {"AerodromePresentOrForecastWeather": {"VCSH"}}
    # Extract path uses last segment; exercise alias with codelist_name=4678 (IWXXM mid-path).
    parser._extract_codelist_references = (  # type: ignore[method-assign]
        lambda _tree: [("http://codes.wmo.int/306/4678/VCSH", "4678", "/wx")]
    )
    xml = (
        '<root xmlns:xlink="http://www.w3.org/1999/xlink"><wx xlink:href="http://codes.wmo.int/306/4678/VCSH"/></root>'
    )
    result = parser.validate_xml_codelists(xml)
    codes = {issue.code for issue in result.issues}
    assert "CODELIST_NOT_FOUND" not in codes


def test_4678_alias_red_when_aerodrome_rdf_absent(tmp_path: Path) -> None:
    """Without Aerodrome RDF (and without bare 4678), CODELIST_NOT_FOUND still fires."""
    settings = SimpleNamespace(
        wmo_online_validation=False,
        wmo_validation_timeout=1,
        wmo_registry_cache_ttl=0,
        wmo_registry_url="https://codes.wmo.int",
    )
    parser = CodeListParser(tmp_path, settings=settings)
    parser._loaded = True
    parser._cache = {}
    parser._extract_codelist_references = (  # type: ignore[method-assign]
        lambda _tree: [("http://codes.wmo.int/306/4678/VCSH", "4678", "/wx")]
    )
    result = parser.validate_xml_codelists("<root/>")
    assert any(issue.code == "CODELIST_NOT_FOUND" for issue in result.issues)
