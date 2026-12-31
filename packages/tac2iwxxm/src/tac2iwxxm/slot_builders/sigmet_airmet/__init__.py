"""Read a SIGMET or AIRMET into named values."""

from tac2iwxxm.slot_builders.sigmet_airmet.airmet import parse_airmet
from tac2iwxxm.slot_builders.sigmet_airmet.sigmet import parse_sigmet

__all__ = ["parse_airmet", "parse_sigmet"]
