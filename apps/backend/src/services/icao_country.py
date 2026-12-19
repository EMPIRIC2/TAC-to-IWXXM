"""ICAO location indicator to country and ICAO region (FR-090, D-027).

Port of the country and region tables in
``apps/frontend/src/utils/liveMapIcaoPrefixTable.ts`` so the Live feed and
Station health pages name places the same way as the Live map.

[Corpus: fr FR-090..FR-097] [Corpus: product §F37]
"""

from __future__ import annotations

from typing import Final

_REGION_BY_LETTER: Final[dict[str, str]] = {
    "A": "APAC",
    "B": "EUR/NAT",
    "C": "NAM",
    "D": "AFI",
    "E": "EUR/NAT",
    "F": "AFI",
    "G": "AFI",
    "H": "AFI",
    "K": "NAM",
    "L": "EUR/NAT",
    "M": "CAR",
    "N": "APAC",
    "O": "MID",
    "P": "APAC",
    "R": "APAC",
    "S": "SAM",
    "T": "CAR",
    "U": "EUR/NAT",
    "V": "APAC",
    "W": "APAC",
    "Y": "APAC",
    "Z": "APAC",
}

# Two-letter prefixes whose region differs from their letter (Alaska).
_REGION_BY_PREFIX: Final[dict[str, str]] = {
    "PA": "NAM",
    "PF": "NAM",
    "PO": "NAM",
    "PP": "NAM",
}

_COUNTRY_BY_PREFIX: Final[dict[str, str]] = {
    # Asia-Pacific: A, N, P, R, V, W, Y, Z
    "AG": "Solomon Islands",
    "AN": "Nauru",
    "AY": "Papua New Guinea",
    "NC": "Cook Islands",
    "NF": "Fiji / Tonga",
    "NG": "Kiribati / Tuvalu",
    "NI": "Niue",
    "NL": "Wallis and Futuna",
    "NS": "Samoa",
    "NT": "French Polynesia",
    "NV": "Vanuatu",
    "NW": "New Caledonia",
    "NZ": "New Zealand",
    "PA": "Alaska (USA)",
    "PB": "Baker Island",
    "PC": "Kiribati (Canton)",
    "PF": "Alaska (USA)",
    "PG": "Guam / Northern Mariana Islands",
    "PH": "Hawaii (USA)",
    "PJ": "Johnston Atoll",
    "PK": "Marshall Islands",
    "PL": "Kiribati (Line Islands)",
    "PM": "Midway Atoll",
    "PO": "Alaska (USA)",
    "PP": "Alaska (USA)",
    "PT": "Micronesia / Palau",
    "PW": "Wake Island",
    "RC": "Taiwan",
    "RJ": "Japan",
    "RK": "South Korea",
    "RO": "Japan (Okinawa)",
    "RP": "Philippines",
    "VA": "India (West)",
    "VC": "Sri Lanka",
    "VD": "Cambodia",
    "VE": "India (East)",
    "VG": "Bangladesh",
    "VH": "Hong Kong",
    "VI": "India (North)",
    "VL": "Laos",
    "VM": "Macao",
    "VN": "Nepal",
    "VO": "India (South)",
    "VQ": "Bhutan",
    "VR": "Maldives",
    "VT": "Thailand",
    "VV": "Vietnam",
    "VY": "Myanmar",
    "WA": "Indonesia",
    "WB": "Brunei / Malaysia (East)",
    "WI": "Indonesia",
    "WM": "Malaysia",
    "WP": "Timor-Leste",
    "WQ": "Indonesia",
    "WR": "Indonesia",
    "WS": "Singapore",
    "ZK": "North Korea",
    "ZM": "Mongolia",
    # Europe: B, E, L, U
    "BG": "Greenland",
    "BI": "Iceland",
    "BK": "Kosovo",
    "EB": "Belgium",
    "ED": "Germany",
    "EE": "Estonia",
    "EF": "Finland",
    "EG": "United Kingdom",
    "EH": "Netherlands",
    "EI": "Ireland",
    "EK": "Denmark",
    "EL": "Luxembourg",
    "EN": "Norway",
    "EP": "Poland",
    "ES": "Sweden",
    "ET": "Germany",
    "EV": "Latvia",
    "EY": "Lithuania",
    "LA": "Albania",
    "LB": "Bulgaria",
    "LC": "Cyprus",
    "LD": "Croatia",
    "LE": "Spain",
    "LF": "France",
    "LG": "Greece",
    "LH": "Hungary",
    "LI": "Italy",
    "LJ": "Slovenia",
    "LK": "Czechia",
    "LL": "Israel",
    "LM": "Malta",
    "LN": "Monaco",
    "LO": "Austria",
    "LP": "Portugal",
    "LQ": "Bosnia and Herzegovina",
    "LR": "Romania",
    "LS": "Switzerland",
    "LT": "Türkiye",
    "LU": "Moldova",
    "LV": "Palestine",
    "LW": "North Macedonia",
    "LX": "Gibraltar",
    "LY": "Serbia / Montenegro",
    "LZ": "Slovakia",
    "UA": "Kazakhstan",
    "UB": "Azerbaijan",
    "UC": "Kyrgyzstan",
    "UD": "Armenia",
    "UE": "Russia",
    "UG": "Georgia",
    "UH": "Russia",
    "UI": "Russia",
    "UK": "Ukraine",
    "UL": "Russia",
    "UM": "Belarus",
    "UN": "Russia",
    "UO": "Russia",
    "UR": "Russia",
    "US": "Russia",
    "UT": "Uzbekistan / Tajikistan / Turkmenistan",
    "UU": "Russia",
    "UW": "Russia",
    # Africa: D, F, G, H
    "DA": "Algeria",
    "DB": "Benin",
    "DF": "Burkina Faso",
    "DG": "Ghana",
    "DI": "Côte d'Ivoire",
    "DN": "Nigeria",
    "DR": "Niger",
    "DT": "Tunisia",
    "DX": "Togo",
    "FA": "South Africa",
    "FB": "Botswana",
    "FC": "Congo",
    "FD": "Eswatini",
    "FE": "Central African Republic",
    "FG": "Equatorial Guinea",
    "FH": "Ascension Island",
    "FI": "Mauritius",
    "FJ": "British Indian Ocean Territory",
    "FK": "Cameroon",
    "FL": "Zambia",
    "FM": "Madagascar / Comoros / Réunion",
    "FN": "Angola",
    "FO": "Gabon",
    "FP": "São Tomé and Príncipe",
    "FQ": "Mozambique",
    "FS": "Seychelles",
    "FT": "Chad",
    "FV": "Zimbabwe",
    "FW": "Malawi",
    "FX": "Lesotho",
    "FY": "Namibia",
    "FZ": "DR Congo",
    "GA": "Mali",
    "GB": "Gambia",
    "GC": "Canary Islands",
    "GE": "Ceuta / Melilla",
    "GF": "Sierra Leone",
    "GG": "Guinea-Bissau",
    "GL": "Liberia",
    "GM": "Morocco",
    "GO": "Senegal",
    "GQ": "Mauritania",
    "GS": "Western Sahara",
    "GU": "Guinea",
    "GV": "Cabo Verde",
    "HA": "Ethiopia",
    "HB": "Burundi",
    "HC": "Somalia",
    "HD": "Djibouti",
    "HE": "Egypt",
    "HH": "Eritrea",
    "HK": "Kenya",
    "HL": "Libya",
    "HR": "Rwanda",
    "HS": "Sudan",
    "HT": "Tanzania",
    "HU": "Uganda",
    # Middle East: O
    "OA": "Afghanistan",
    "OB": "Bahrain",
    "OE": "Saudi Arabia",
    "OI": "Iran",
    "OJ": "Jordan",
    "OK": "Kuwait",
    "OL": "Lebanon",
    "OM": "United Arab Emirates",
    "OO": "Oman",
    "OP": "Pakistan",
    "OR": "Iraq",
    "OS": "Syria",
    "OT": "Qatar",
    "OY": "Yemen",
    # Caribbean / Central America: M, T
    "MB": "Turks and Caicos Islands",
    "MD": "Dominican Republic",
    "MG": "Guatemala",
    "MH": "Honduras",
    "MK": "Jamaica",
    "MM": "Mexico",
    "MN": "Nicaragua",
    "MP": "Panama",
    "MR": "Costa Rica",
    "MS": "El Salvador",
    "MT": "Haiti",
    "MU": "Cuba",
    "MW": "Cayman Islands",
    "MY": "Bahamas",
    "MZ": "Belize",
    "TA": "Antigua and Barbuda",
    "TB": "Barbados",
    "TD": "Dominica",
    "TF": "Guadeloupe / Martinique",
    "TG": "Grenada",
    "TI": "US Virgin Islands",
    "TJ": "Puerto Rico",
    "TK": "Saint Kitts and Nevis",
    "TL": "Saint Lucia",
    "TN": "Caribbean Netherlands",
    "TQ": "Anguilla",
    "TR": "Montserrat",
    "TT": "Trinidad and Tobago",
    "TU": "British Virgin Islands",
    "TV": "Saint Vincent and the Grenadines",
    "TX": "Bermuda",
    # South America: S
    "SA": "Argentina",
    "SB": "Brazil",
    "SC": "Chile",
    "SD": "Brazil",
    "SE": "Ecuador",
    "SF": "Falkland Islands",
    "SG": "Paraguay",
    "SK": "Colombia",
    "SL": "Bolivia",
    "SM": "Suriname",
    "SN": "Brazil",
    "SO": "French Guiana",
    "SP": "Peru",
    "SS": "Brazil",
    "SU": "Uruguay",
    "SV": "Venezuela",
    "SW": "Brazil",
    "SY": "Guyana",
}

# Whole-letter countries: every two-letter prefix under the letter.
_COUNTRY_BY_LETTER: Final[dict[str, str]] = {
    "C": "Canada",
    "K": "United States",
    "Y": "Australia",
    "Z": "China",
}


def _code(icao: str) -> str:
    """Return the trimmed upper-case indicator.

    Parameters
    ----------
    icao : str
        Location indicator in any case.

    Returns
    -------
    str
        Upper-case indicator without surrounding space.
    """
    return (icao or "").strip().upper()


def country_for_icao(icao: str) -> str | None:
    """Return the country or territory for an ICAO location indicator.

    Parameters
    ----------
    icao : str
        Location indicator, such as ``TTPP``.

    Returns
    -------
    str | None
        Country or territory name, or None when the prefix is not known.

    Examples
    --------
    >>> country_for_icao("TTPP")
    'Trinidad and Tobago'
    >>> country_for_icao("CYYZ")
    'Canada'
    >>> country_for_icao("QQQQ") is None
    True
    """
    code = _code(icao)
    if len(code) < 2:
        return None
    return _COUNTRY_BY_PREFIX.get(code[:2]) or _COUNTRY_BY_LETTER.get(code[0])


def icao_region_for(icao: str) -> str:
    """Return the ICAO region group for a location indicator.

    Parameters
    ----------
    icao : str
        Location indicator, such as ``TTPP``.

    Returns
    -------
    str
        One of ``CAR``, ``NAM``, ``SAM``, ``EUR/NAT``, ``AFI``, ``MID``,
        ``APAC`` or ``Other``.

    Examples
    --------
    >>> icao_region_for("TTPP")
    'CAR'
    >>> icao_region_for("PANC")
    'NAM'
    >>> icao_region_for("")
    'Other'
    """
    code = _code(icao)
    if not code:
        return "Other"
    return _REGION_BY_PREFIX.get(code[:2]) or _REGION_BY_LETTER.get(code[0]) or "Other"


__all__ = ["country_for_icao", "icao_region_for"]
