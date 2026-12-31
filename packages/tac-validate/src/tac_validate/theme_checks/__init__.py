"""Checks that the detector packs call by name, grouped by rule theme."""

from tac_validate.theme_checks.cloud import R4_CODES, hatch_r4, hatch_r4_membership, r4_cloud
from tac_validate.theme_checks.identity_order import R1_CODES, hatch_r1, hatch_r1_order, r1_identity_order
from tac_validate.theme_checks.modifiers import R8_CODES, hatch_r8, r8_modifiers, r8_nil_gate
from tac_validate.theme_checks.product_checklists import hatch_airmet, hatch_sigmet, hatch_taf, hatch_tca, hatch_vaa
from tac_validate.theme_checks.remarks import R5_CODES, hatch_r5, hatch_r5_pk_wind, r5_remarks
from tac_validate.theme_checks.weather import R3_CODES, hatch_r3, r3_weather

__all__ = [
    "R1_CODES",
    "R3_CODES",
    "R4_CODES",
    "R5_CODES",
    "R8_CODES",
    "hatch_airmet",
    "hatch_r1",
    "hatch_r1_order",
    "hatch_r3",
    "hatch_r4",
    "hatch_r4_membership",
    "hatch_r5",
    "hatch_r5_pk_wind",
    "hatch_r8",
    "hatch_sigmet",
    "hatch_taf",
    "hatch_tca",
    "hatch_vaa",
    "r1_identity_order",
    "r3_weather",
    "r4_cloud",
    "r5_remarks",
    "r8_modifiers",
    "r8_nil_gate",
]
