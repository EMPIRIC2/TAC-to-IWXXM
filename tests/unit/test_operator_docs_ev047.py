"""Operator docs gates — public help one-pager + local guides opt-in.

Tracked one-pager lives under ``apps/frontend/public/help-files/`` (served with the
web app). ``docs/guides/`` remains local opt-in. [Corpus: tests] [Corpus: product §F7]
"""

from __future__ import annotations

from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
PUBLIC_ONE_PAGER = (
    ROOT / "apps" / "frontend" / "public" / "help-files" / "operator-one-pager.md"
)
PUBLIC_HANDBOOK = (
    ROOT / "apps" / "frontend" / "public" / "help-files" / "operator-handbook.md"
)
LOCAL_ONE_PAGER = ROOT / "docs" / "guides" / "operator-one-pager.md"
LOCAL_HANDBOOK = ROOT / "docs" / "guides" / "operator-handbook.md"
README = ROOT / "README.md"
AGENTS = ROOT / "AGENTS.md"
PRODUCT = ROOT / "docs" / "product-requirements.md"


@pytest.mark.unit
def test_public_operator_one_pager_covers_required_topics() -> None:
    """Success: tracked public one-pager covers Convert / Validate / pitfalls."""
    assert PUBLIC_ONE_PAGER.is_file()
    text = PUBLIC_ONE_PAGER.read_text(encoding="utf-8")
    lower = text.lower()
    assert "convert" in lower
    assert "validate" in lower
    assert "download" in lower
    assert "soft preview" in lower
    assert "bulletin_date" in lower or "bulletin date" in lower
    assert "paste" in lower
    assert "[Corpus:" not in text


@pytest.mark.unit
def test_public_operator_handbook_covers_convert_validate() -> None:
    """Success: tracked public handbook covers convert and validate."""
    assert PUBLIC_HANDBOOK.is_file()
    text = PUBLIC_HANDBOOK.read_text(encoding="utf-8")
    lower = text.lower()
    assert "convert" in lower
    assert "validate" in lower
    assert "bulletin_date" in lower or "bulletin date" in lower


@pytest.mark.unit
def test_operator_one_pager_local_opt_in_or_covers_flow() -> None:
    """Local guides remain optional; AGENTS documents the opt-in tree."""
    if LOCAL_ONE_PAGER.is_file():
        text = LOCAL_ONE_PAGER.read_text(encoding="utf-8")
        assert "Convert" in text or "convert" in text
        assert "Validate" in text or "validate" in text
        assert "Download" in text or "download" in text
        assert "[Corpus:" not in text
        return
    agents = AGENTS.read_text(encoding="utf-8")
    assert "docs/guides/" in agents
    assert "Local opt-in" in agents or "local opt-in" in agents.lower()


@pytest.mark.unit
def test_operator_handbook_local_opt_in_or_required_sections() -> None:
    """Failure path when local handbook absent: product requirements still list F7."""
    if LOCAL_HANDBOOK.is_file():
        text = LOCAL_HANDBOOK.read_text(encoding="utf-8")
        lower = text.lower()
        assert "convert" in lower
        assert "validate" in lower
        return
    product = PRODUCT.read_text(encoding="utf-8")
    assert "F7" in product or "Convert" in product


@pytest.mark.unit
def test_readme_mentions_public_help_or_docs() -> None:
    """Validation: README points operators at the public help one-pager."""
    text = README.read_text(encoding="utf-8")
    assert "docs/" in text or "/help/" in text
    assert "operator-one-pager" in text or "Help" in text
