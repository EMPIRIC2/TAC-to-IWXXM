"""Read the heading of a bulletin and split it into reports."""

from tac2iwxxm.bulletin.errors import BulletinSplitError
from tac2iwxxm.bulletin.file_name import iwxxm_filename
from tac2iwxxm.bulletin.heading import bbb_to_report_status, format_ahl, map_t1t2, parse_ahl, text_has_ahl
from tac2iwxxm.bulletin.operator_heading import (
    apply_operator_ahl,
    infer_operator_ahl,
    normalize_ahl_line,
    prepare_text_with_operator_ahl,
)
from tac2iwxxm.bulletin.report_splitter import split_bulletin

__all__ = [
    "BulletinSplitError",
    "apply_operator_ahl",
    "bbb_to_report_status",
    "format_ahl",
    "infer_operator_ahl",
    "iwxxm_filename",
    "map_t1t2",
    "normalize_ahl_line",
    "parse_ahl",
    "prepare_text_with_operator_ahl",
    "split_bulletin",
    "text_has_ahl",
]
