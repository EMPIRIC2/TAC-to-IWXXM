"""Read a METAR or SPECI into named values."""

from tac2iwxxm.slot_builders.metar_speci.report import parse_metar_speci
from tac2iwxxm.slot_builders.metar_speci.report_text import fold_observation_case
from tac2iwxxm.slot_builders.metar_speci.units import parse_statute_mile_fraction

__all__ = ["fold_observation_case", "parse_metar_speci", "parse_statute_mile_fraction"]
