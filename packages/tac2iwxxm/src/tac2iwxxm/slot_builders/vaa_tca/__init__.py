"""Read a volcanic ash or tropical cyclone advisory into named values."""

from tac2iwxxm.slot_builders.vaa_tca.tropical_cyclone_advisory import parse_tca
from tac2iwxxm.slot_builders.vaa_tca.volcanic_ash_advisory import parse_vaa

__all__ = ["parse_tca", "parse_vaa"]
