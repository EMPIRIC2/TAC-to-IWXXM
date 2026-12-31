"""Typing stub for exec-loaded split package (EV-tac2iwxxm-models-split)."""

from tac2iwxxm.models import ConvertResult as ConvertResult

class ConvertError(Exception):
    def __init__(self, *args: object, **kwargs: object) -> None: ...

def convert(
    tac: str,
    *,
    product: str = ...,
    profile: str | None = ...,
    iwxxm_version: str | None = ...,
    **kwargs: object,
) -> ConvertResult: ...

__all__ = [
    "ConvertError",
    "ConvertResult",
    "convert",
]
