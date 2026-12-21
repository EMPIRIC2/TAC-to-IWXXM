"""BUG-2026-11-10 — Map send to converter must keep results drawer open.

Map Send lives on the Live map page (App → pendingMapTac). The results drawer
and the old Convert workbench were retired in UI redesign phase 2 (FR-085):
App hands the TAC to ``ConvertPage`` as ``pendingTac`` and Convert hosts no
Map tab. Behavioral UI repro:
``apps/frontend/src/app/components/convert/ConvertDrawers.test.tsx``
(``loads a report handed over from Live map or History``).
"""

from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
FRONTEND = ROOT / "apps" / "frontend" / "src"
CONVERT_PAGE = FRONTEND / "app" / "components" / "convert" / "ConvertPage.tsx"
APP = FRONTEND / "app" / "App.tsx"
UI_REPRO = FRONTEND / "app" / "components" / "convert" / "ConvertDrawers.test.tsx"
RETIRED = (
    FRONTEND / "app" / "components" / "FileConverter.tsx",
    FRONTEND / "app" / "components" / "FileConverter.test.tsx",
    FRONTEND / "utils" / "convertResultsDrawer.ts",
)


def test_bug_2026_11_10_map_send_hands_the_tac_to_convert() -> None:
    """Live map Send loads the TAC into Convert; Convert has no embedded Map tab."""
    page = CONVERT_PAGE.read_text(encoding="utf-8")
    app = APP.read_text(encoding="utf-8")
    handler = app.split("const handleMapOpenPlace", 1)[1].split(
        "const handleContinueAsGuest",
        1,
    )[0]
    assert "setPendingMapTac(tac);" in handler
    assert "setCurrentView('converter');" in handler
    assert "pendingTac={pendingMapTac}" in app
    assert "onPendingTacConsumed={() => setPendingMapTac(null)}" in app
    assert "load(pendingTac);" in page
    assert "convert-weather-map" not in page
    assert "convert-results-tab-map" not in page
    assert not [path for path in RETIRED if path.exists()]


def test_bug_2026_11_10_map_send_ui_repro_loads_the_handoff() -> None:
    """Vitest must assert the handed-over TAC lands in the Convert editor."""
    assert UI_REPRO.is_file()
    src = UI_REPRO.read_text(encoding="utf-8")
    assert "loads a report handed over from Live map or History" in src
    assert "renderPage({ pendingTac: 'METAR KJFK 111800Z=' })" in src
    assert "expect(onPendingTacConsumed).toHaveBeenCalled();" in src
