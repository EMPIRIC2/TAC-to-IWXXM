"""Templates that show how a TAC pattern becomes IWXXM fields."""

from tac2iwxxm.conversion_templates.catalog import (
    fork_first_party,
    get_first_party_template,
    list_first_party_templates,
)
from tac2iwxxm.conversion_templates.preview import preview_bridge
from tac2iwxxm.conversion_templates.template import compile_pattern, reorder_slots, slot_from_dict, template_from_dict
from tac2iwxxm.models import BridgePreview, ConversionTemplate, Slot
from tac2iwxxm.models.conversion_template import BridgeCapture, BridgeSkipped

__all__ = [
    "BridgeCapture",
    "BridgePreview",
    "BridgeSkipped",
    "ConversionTemplate",
    "Slot",
    "compile_pattern",
    "fork_first_party",
    "get_first_party_template",
    "list_first_party_templates",
    "preview_bridge",
    "reorder_slots",
    "slot_from_dict",
    "template_from_dict",
]
