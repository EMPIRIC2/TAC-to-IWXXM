"""Addresses of the XML namespaces and code lists."""

from __future__ import annotations

NS = {
    "2025-2": "http://icao.int/iwxxm/2025-2",
    "2023-1": "http://icao.int/iwxxm/2023-1",
}


CLOUD_HREF = "http://codes.wmo.int/49-2/CloudAmountReportedAtAerodrome/{amt}"
CLOUD_TYPE_HREF = "http://codes.wmo.int/49-2/SigConvectiveCloudType/{ctype}"
WX_HREF = "http://codes.wmo.int/306/4678/{code}"
NIL_MISSING = "http://codes.wmo.int/common/nil/missing"
NIL_NOSIG = "http://codes.wmo.int/common/nil/noSignificantChange"
NIL_NSC = "http://codes.wmo.int/common/nil/nothingOfOperationalSignificance"
NIL_NCD = "http://codes.wmo.int/common/nil/notDetectedByAutoSystem"
NIL_NOT_OBS = "http://codes.wmo.int/common/nil/notObservable"
NIL_INAPPLICABLE = "http://codes.wmo.int/common/nil/inapplicable"
SEA_STATE_HREF = "http://codes.wmo.int/bufr4/codeflag/0-22-061/{state}"


__all__ = [
    "CLOUD_HREF",
    "CLOUD_TYPE_HREF",
    "NIL_INAPPLICABLE",
    "NIL_MISSING",
    "NIL_NCD",
    "NIL_NOSIG",
    "NIL_NOT_OBS",
    "NIL_NSC",
    "NS",
    "SEA_STATE_HREF",
    "WX_HREF",
]
