"""Convert one TAC report to IWXXM."""

from tac2iwxxm.convert.converter import convert
from tac2iwxxm.convert.errors import ConvertError

__all__ = ["ConvertError", "convert"]
