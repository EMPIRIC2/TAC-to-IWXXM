"""Typing stub for tac2iwxxm public package API (EV-tac2iwxxm-models-split)."""

from tac_decoding.decode import DecodeResidual as DecodeResidual
from tac_decoding.decode import DecodeResult as DecodeResult
from tac_decoding.decode import DecodeSegment as DecodeSegment

from tac2iwxxm.bulletin import BulletinSplitError as BulletinSplitError
from tac2iwxxm.models import AhlParts as AhlParts
from tac2iwxxm.models import BulletinMeta as BulletinMeta
from tac2iwxxm.models import BulletinSplit as BulletinSplit
from tac2iwxxm.models import ConvertIssue as ConvertIssue
from tac2iwxxm.models import ConvertResult as ConvertResult

__version__: str

class ConvertError(Exception):
    def __init__(self, *args: object, **kwargs: object) -> None: ...

def apply_operator_ahl(*args: object, **kwargs: object) -> str: ...
def bbb_to_report_status(bbb: str | None) -> object: ...
def convert(tac: str, **kwargs: object) -> ConvertResult: ...
def decode_tac(tac: str, **kwargs: object) -> DecodeResult: ...
def format_ahl(*args: object, **kwargs: object) -> str: ...
def infer_operator_ahl(*args: object, **kwargs: object) -> str | None: ...
def iwxxm_filename(*args: object, **kwargs: object) -> str: ...
def map_t1t2(*args: object, **kwargs: object) -> object: ...
def normalize_ahl_line(*args: object, **kwargs: object) -> str: ...
def parse_ahl(*args: object, **kwargs: object) -> AhlParts: ...
def prepare_text_with_operator_ahl(*args: object, **kwargs: object) -> str: ...
def rust_available() -> bool: ...
def rust_module() -> object: ...
def scan_metar_tokens(*args: object, **kwargs: object) -> object: ...
def split_bulletin(text: str, *, product: str = ...) -> BulletinSplit: ...
def text_has_ahl(*args: object, **kwargs: object) -> bool: ...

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
    "infer_operator_ahl",
    "iwxxm_filename",
    "map_t1t2",
    "normalize_ahl_line",
    "parse_ahl",
    "prepare_text_with_operator_ahl",
    "rust_available",
    "rust_module",
    "scan_metar_tokens",
    "split_bulletin",
    "text_has_ahl",
]
