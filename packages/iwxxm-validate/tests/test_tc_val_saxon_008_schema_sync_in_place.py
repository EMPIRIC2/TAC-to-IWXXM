"""TC-VAL-SAXON-008: a schema sync never takes a file away from a validator that is running.

A wheel build, an editable install and ``make sync-iwxxm-validate-schemas`` all run the sync.
It used to delete the whole tree first, so a report validated in that second was rejected with
``SCHEMATRON_VALIDATE_ERROR`` (I/O error on a code-list file).

Spec: docs/test-plan.csv TC-VAL-SAXON-008.
[Corpus: product §F2] [Corpus: product §F13] [Corpus: tests]
"""

from __future__ import annotations

import importlib.util
import json
from pathlib import Path
from types import ModuleType

import pytest

SYNC_SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "sync_runtime_schemas.py"
CODE_LIST = Path("iwxxm/2025-2/IWXXM/rule/codes.rdf")


@pytest.fixture
def sync(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> ModuleType:
    """Load the sync script on a small copy of the repository layout."""
    spec = importlib.util.spec_from_file_location("sync_runtime_schemas_in_place", SYNC_SCRIPT)
    assert spec is not None
    assert spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    vendor = tmp_path / "vendor" / "schemas"
    for name in (
        "iwxxm/2025-2/IWXXM/iwxxm.xsd",
        str(CODE_LIST),
        "iwxxm/externalSchema/gml.xsd",
        "iwxxm-us/3.0/us.xsd",
        "iwxxm-ca/3.0/ca.xsd",
    ):
        path = vendor / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(f"first {name}", encoding="utf-8")
    package = tmp_path / "package"
    dest = package / "src" / "schemas"
    dest.mkdir(parents=True)
    (dest / "MANIFEST.json").write_text(json.dumps({"iwxxm_versions": ["2025-2"]}), encoding="utf-8")
    for name, value in {
        "REPO_ROOT": tmp_path,
        "PACKAGE_ROOT": package,
        "VENDOR": vendor,
        "DEST_ROOT": dest,
        "MANIFEST_PATH": dest / "MANIFEST.json",
    }.items():
        monkeypatch.setattr(module, name, value)
    module.sync()
    return module


def _identity(root: Path) -> dict[Path, tuple[int, int]]:
    """Inode and change time of each schema file; both stay the same only when a file is not touched."""
    return {
        path: (path.stat().st_ino, path.stat().st_ctime_ns)
        for path in root.rglob("*")
        if path.is_file() and path.name != "LAST_SYNC.json"
    }


def test_tc_val_saxon_008_repeat_sync_touches_no_current_file(sync: ModuleType) -> None:
    """TC-VAL-SAXON-008: a repeat sync leaves each file that is already correct in place."""
    before = _identity(sync.DEST_ROOT)
    assert len(before) == 6
    sync.sync()
    assert _identity(sync.DEST_ROOT) == before


def test_tc_val_saxon_008_changed_file_is_swapped_whole(sync: ModuleType) -> None:
    """TC-VAL-SAXON-008: a reader that has the old file open keeps the old content to its end."""
    target = sync.DEST_ROOT / CODE_LIST
    old = target.read_text(encoding="utf-8")
    (sync.VENDOR / CODE_LIST).write_text("second", encoding="utf-8")
    with target.open(encoding="utf-8") as reader:
        sync.sync()
        assert reader.read() == old
    assert target.read_text(encoding="utf-8") == "second"


def test_tc_val_saxon_008_clean_removes_only_files_that_left_vendor(sync: ModuleType) -> None:
    """TC-VAL-SAXON-008: files and folders that vendor no longer has are removed, and no work file stays."""
    current = set(_identity(sync.DEST_ROOT))
    stale = sync.DEST_ROOT / "iwxxm" / "2019-1" / "IWXXM" / "old.xsd"
    stale.parent.mkdir(parents=True)
    stale.write_text("old", encoding="utf-8")
    sync.sync(clean=False)
    assert stale.is_file()
    sync.sync(clean=True)
    assert set(_identity(sync.DEST_ROOT)) == current
    assert not (sync.DEST_ROOT / "iwxxm" / "2019-1").exists()
    assert [path.name for path in sync.PACKAGE_ROOT.iterdir()] == ["src"]
