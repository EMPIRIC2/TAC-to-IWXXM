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
    infer_operator_ahl,
    iwxxm_filename,
    map_t1t2,
    normalize_ahl_line,
    parse_ahl,
    prepare_text_with_operator_ahl,
    split_bulletin,
    text_has_ahl,
)
from tac2iwxxm.convert import ConvertError, convert
from tac2iwxxm.decode import DecodeResidual, DecodeResult, DecodeSegment, decode_tac
from tac2iwxxm.iwxxm_guards import (
    NNNN_ON_IWXXM_REFUSED,
    iwxxm_has_aftn_nnnn,
    refuse_nnnn_on_iwxxm,
)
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
    "NNNN_ON_IWXXM_REFUSED",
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
    "infer_operator_ahl",
    "iwxxm_filename",
    "iwxxm_has_aftn_nnnn",
    "map_t1t2",
    "normalize_ahl_line",
    "parse_ahl",
    "prepare_text_with_operator_ahl",
    "refuse_nnnn_on_iwxxm",
    "rust_available",
    "rust_module",
    "scan_metar_tokens",
    "split_bulletin",
    "text_has_ahl",
]
