#!/usr/bin/env python3
"""Sync the E10-34 runtime schema subset into ``iwxxm_validate/schemas``.

Copies pinned files from monorepo ``vendor/schemas/*`` into the package tree so
hatch/maturin wheels can ship XSD + Schematron + catalogs without modelling /
translation bulk (E10-34 / E10-6).

Every wheel build and editable install runs this, often while another process
validates reports from the same tree. So a file that is already correct is not
touched, and a changed file is swapped in whole: a reader never finds a gap.

Usage
-----
From repo root::

    make sync-iwxxm-validate-schemas
    # or:
    python packages/iwxxm-validate/scripts/sync_runtime_schemas.py
"""

from __future__ import annotations

import argparse
import filecmp
import json
import os
import shutil
import sys
import tempfile
from pathlib import Path

PACKAGE_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = PACKAGE_ROOT.parents[1]
DEST_ROOT = PACKAGE_ROOT / "src" / "iwxxm_validate" / "schemas"
MANIFEST_PATH = DEST_ROOT / "MANIFEST.json"
VENDOR = REPO_ROOT / "vendor" / "schemas"

# Directory / file name fragments never copied into the wheel subset.
_SKIP_DIR_NAMES = frozenset(
    {
        "html",
        "examples",
        "XMI",
        "documentation",
        ".git",
        "__pycache__",
    }
)


def _load_manifest() -> dict:
    """Return the committed subset policy from ``MANIFEST.json``."""
    return json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))


def _should_skip(path: Path, *, relative_to: Path) -> bool:
    """Return True when ``path`` is under an excluded documentation/modelling tree."""
    try:
        parts = path.relative_to(relative_to).parts
    except ValueError:
        parts = path.parts
    return any(part in _SKIP_DIR_NAMES for part in parts)


def _tree_files(src: Path, dest: Path) -> dict[Path, Path]:
    """
    Map each target under ``dest`` to its file in ``src``, skipping excluded directory names.

    Returns
    -------
    dict[Path, Path]
        Source file for each target path.
    """
    if not src.is_dir():
        raise FileNotFoundError(f"vendor source missing: {src}")
    return {
        dest / path.relative_to(src): path
        for path in src.rglob("*")
        if path.is_file() and not _should_skip(path, relative_to=src)
    }


def _version_files(version: str) -> dict[Path, Path]:
    """Map the targets of ``*.xsd`` and ``rule/**`` for one IWXXM release line."""
    src_iwxxm = VENDOR / "iwxxm" / version / "IWXXM"
    if not src_iwxxm.is_dir():
        raise FileNotFoundError(f"IWXXM version tree missing: {src_iwxxm}")
    dest_iwxxm = DEST_ROOT / "iwxxm" / version / "IWXXM"
    rule_src = src_iwxxm / "rule"
    if not rule_src.is_dir():
        raise FileNotFoundError(f"Schematron rule dir missing: {rule_src}")
    return {dest_iwxxm / xsd.name: xsd for xsd in src_iwxxm.glob("*.xsd")} | _tree_files(rule_src, dest_iwxxm / "rule")


def _publish(files: dict[Path, Path]) -> None:
    """Copy new and changed files into place; each one appears whole or not at all."""
    # Same disk as the target, so os.replace is atomic; outside src, so no wheel picks it up.
    with tempfile.TemporaryDirectory(prefix=".schema-sync-", dir=PACKAGE_ROOT) as staging:
        for target, src in files.items():
            if target.is_file() and filecmp.cmp(src, target, shallow=False):
                continue
            target.parent.mkdir(parents=True, exist_ok=True)
            fresh = Path(staging) / target.name
            shutil.copy2(src, fresh)
            os.replace(fresh, target)


def _prune(root: Path, keep: set[Path]) -> None:
    """Remove files under ``root`` that are not in ``keep``, then the folders that held only those."""
    keep_dirs = {parent for path in keep for parent in path.parents}
    for path in sorted(root.rglob("*"), reverse=True):
        if path.is_dir():
            if path not in keep_dirs:
                path.rmdir()
        elif path not in keep:
            path.unlink()


def sync(*, clean: bool = True) -> dict:
    """
    Materialize the runtime schema subset under ``iwxxm_validate/schemas``.

    Parameters
    ----------
    clean :
        When True, remove files under ``iwxxm`` / ``iwxxm-us`` / ``iwxxm-ca`` that vendor no
        longer has, after the copy (keeps ``MANIFEST.json``).

    Returns
    -------
    dict
        Sync summary (versions, file counts, byte size).
    """
    if not VENDOR.is_dir():
        raise FileNotFoundError(f"vendor schemas root missing: {VENDOR}")

    policy = _load_manifest()
    versions: list[str] = list(policy["iwxxm_versions"])

    groups = {f"iwxxm/{version}": _version_files(version) for version in versions}
    for name in ("iwxxm/externalSchema", "iwxxm-us", "iwxxm-ca"):
        groups[name] = _tree_files(VENDOR / name, DEST_ROOT / name)
    files = {target: src for group in groups.values() for target, src in group.items()}

    _publish(files)
    if clean:
        for name in ("iwxxm", "iwxxm-us", "iwxxm-ca"):
            _prune(DEST_ROOT / name, set(files))

    counts = {name: len(group) for name, group in groups.items()}
    total_files = sum(counts.values())
    total_bytes = sum(p.stat().st_size for p in DEST_ROOT.rglob("*") if p.is_file() and p.name != "MANIFEST.json")

    summary = {
        "destination": str(DEST_ROOT.relative_to(REPO_ROOT)),
        "iwxxm_versions": versions,
        "file_counts": counts,
        "total_files": total_files,
        "total_bytes": total_bytes,
        "excluded": policy.get("exclude", []),
    }

    # Sync stamp is generated (gitignored); committed MANIFEST.json stays policy-only.
    stamp_path = DEST_ROOT / "LAST_SYNC.json"
    stamp_path.write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    return summary


def main(argv: list[str] | None = None) -> int:
    """CLI entry — sync schemas and print a one-line summary."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--no-clean",
        action="store_true",
        help="Keep files that vendor no longer has",
    )
    args = parser.parse_args(argv)
    try:
        summary = sync(clean=not args.no_clean)
    except FileNotFoundError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
    mb = summary["total_bytes"] / (1024 * 1024)
    # ASCII arrow: Windows cp1252 consoles cannot encode U+2192 (→).
    print(
        f"synced {summary['total_files']} files ({mb:.1f} MiB) -> {summary['destination']} "
        f"(versions={','.join(summary['iwxxm_versions'])})"
    )
    for key, count in summary["file_counts"].items():
        print(f"  {key}: {count}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
