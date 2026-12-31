"""Addresses of the XML namespaces and WMO code lists."""

from __future__ import annotations

NAMESPACES = {
    "2025-2": "http://icao.int/iwxxm/2025-2",
    "2023-1": "http://icao.int/iwxxm/2023-1",
}
CLOUD_HREF = "http://codes.wmo.int/49-2/CloudAmountReportedAtAerodrome/{amt}"
CLOUD_TYPE_HREF = "http://codes.wmo.int/49-2/SigConvectiveCloudType/{ctype}"
WX_HREF = "http://codes.wmo.int/306/4678/{code}"
SIG_PHENOM_HREF = "http://codes.wmo.int/49-2/SigWxPhenomena/{code}"
AIR_PHENOM_HREF = "http://codes.wmo.int/49-2/AirWxPhenomena/{code}"
# WMO 49-2 SigWxPhenomena local names (IWXXM 2025-2 / 2023-1 rule RDF).
SIG_WX_PHENOMENA_CODES = frozenset(
    {
        "EMBD_TS",
        "EMBD_TSGR",
        "FRQ_TS",
        "FRQ_TSGR",
        "HVY_DS",
        "HVY_SS",
        "OBSC_TS",
        "OBSC_TSGR",
        "RDOACT_CLD",
        "SEV_ICE",
        "SEV_ICE_FZRA",
        "SEV_MTW",
        "SEV_TURB",
        "SQL_TS",
        "SQL_TSGR",
        "TC",
        "VA",
    }
)
YUDO_NAME = "DONLON/INTERNATIONAL"
YUDO_POS = "12.34 -12.34"
YUDO_ELEV_M = "12"
# Stable TimeInstant ids for WMO sigmet-multi-location-VA (second collection xlink reuse).
WMO_MULTI_VA_OBS_TIME_ID = "uuid.5299e948-f719-4fd2-85fc-20ad96644250"
WMO_MULTI_VA_FCST_TIME_ID = "uuid.cce9b23a-d604-4194-8f73-2b7357ee4a9c"
NIL_HREF = "http://codes.wmo.int/common/nil/{reason}"
NIL_MISSING = "http://codes.wmo.int/common/nil/missing"
NIL_NOSIG = "http://codes.wmo.int/common/nil/noSignificantChange"
NIL_NSC = "http://codes.wmo.int/common/nil/nothingOfOperationalSignificance"
NIL_NCD = "http://codes.wmo.int/common/nil/notDetectedByAutoSystem"
NIL_NOT_OBS = "http://codes.wmo.int/common/nil/notObservable"
NIL_INAPPLICABLE = "http://codes.wmo.int/common/nil/inapplicable"
SEA_STATE_HREF = "http://codes.wmo.int/bufr4/codeflag/0-22-061/{state}"

__all__ = [
    "AIR_PHENOM_HREF",
    "CLOUD_HREF",
    "CLOUD_TYPE_HREF",
    "NAMESPACES",
    "NIL_HREF",
    "NIL_INAPPLICABLE",
    "NIL_MISSING",
    "NIL_NCD",
    "NIL_NOSIG",
    "NIL_NOT_OBS",
    "NIL_NSC",
    "SEA_STATE_HREF",
    "SIG_PHENOM_HREF",
    "SIG_WX_PHENOMENA_CODES",
    "WMO_MULTI_VA_FCST_TIME_ID",
    "WMO_MULTI_VA_OBS_TIME_ID",
    "WX_HREF",
    "YUDO_ELEV_M",
    "YUDO_NAME",
    "YUDO_POS",
]
