"""Data models for tac2iwxxm (msgspec / dataclass / TypedDict)."""

from __future__ import annotations

from tac2iwxxm.models.bulletin import AhlParts, BulletinMeta, BulletinSplit
from tac2iwxxm.models.conversion_template import (
    BridgeCapture,
    BridgePreview,
    BridgeSkipped,
    ConversionTemplate,
    Slot,
    SlotMode,
    SlotType,
)
from tac2iwxxm.models.convert_result import INCOMPLETE_CODES, ConvertIssue, ConvertResult
from tac2iwxxm.models.emit_map import EmitMap, EmitMapError
from tac2iwxxm.models.ir import (
    ConvertIr,
    LatLonPoint,
    PolygonGeometry,
    TrendGroup,
    VaLocation,
)
from tac2iwxxm.models.library_yaml import (
    CaptureSummary,
    LibraryKindName,
    LibraryLifecycle,
    LibraryYamlReport,
    RegexDiagnostic,
    RegexSeverity,
)

__all__ = [
    "INCOMPLETE_CODES",
    "AhlParts",
    "BridgeCapture",
    "BridgePreview",
    "BridgeSkipped",
    "BulletinMeta",
    "BulletinSplit",
    "CaptureSummary",
    "ConversionTemplate",
    "ConvertIr",
    "ConvertIssue",
    "ConvertResult",
    "EmitMap",
    "EmitMapError",
    "LatLonPoint",
    "LibraryKindName",
    "LibraryLifecycle",
    "LibraryYamlReport",
    "PolygonGeometry",
    "RegexDiagnostic",
    "RegexSeverity",
    "Slot",
    "SlotMode",
    "SlotType",
    "TrendGroup",
    "VaLocation",
]
