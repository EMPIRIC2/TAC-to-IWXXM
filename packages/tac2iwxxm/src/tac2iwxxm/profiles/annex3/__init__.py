"""Write a METAR or SPECI as ICAO IWXXM."""

from tac2iwxxm.profiles.annex3.identifiers import obs_timestamp
from tac2iwxxm.profiles.annex3.metar_speci import build_observation_and_trends, emit_metar_speci_annex3
from tac2iwxxm.profiles.code_lists import NAMESPACES as NS

__all__ = ["NS", "build_observation_and_trends", "emit_metar_speci_annex3", "obs_timestamp"]
