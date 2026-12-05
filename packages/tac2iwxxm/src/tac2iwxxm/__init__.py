"""General TAC → IWXXM converter (F6).

Public entrypoints include :func:`tac2iwxxm.convert.convert`, bulletin helpers,
and decode utilities. Prefer NumPy-style docstrings on public APIs; see
``docs/engineering/docstrings.md``.
"""

from __future__ import annotations

from tac2iwxxm.bulletin import (
    BulletinSplitError,
    apply_operator_ahl,
    bbb_to_report_status,
    format_ahl,
    iwxxm_filename,
    map_t1t2,
    parse_ahl,
    split_bulletin,
    text_has_ahl,
)
from tac2iwxxm.convert import ConvertError, convert
from tac2iwxxm.decode import DecodeResidual, DecodeResult, DecodeSegment, decode_tac
from tac2iwxxm.models import (
    AhlParts,
    BulletinMeta,
    BulletinSplit,
    ConvertIssue,
    ConvertResult,
)
from tac2iwxxm.native import rust_available, rust_module, scan_metar_tokens

__version__ = "2026.11.5.1"

__all__ = [
    "AhlParts",
    "BulletinMeta",
    "BulletinSplit",
    "BulletinSplitError",
    "ConvertError",
    "ConvertIssue",
    "ConvertResult",
    "DecodeResidual",
    "DecodeResult",
    "DecodeSegment",
    "__version__",
    "apply_operator_ahl",
    "bbb_to_report_status",
    "convert",
    "decode_tac",
    "format_ahl",
    "iwxxm_filename",
    "map_t1t2",
    "parse_ahl",
    "rust_available",
    "rust_module",
    "scan_metar_tokens",
    "split_bulletin",
    "text_has_ahl",
]
