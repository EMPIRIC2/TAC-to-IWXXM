"""Tables of the IWXXM releases: supported, release candidate, and no longer supported."""

from typing import Any

from .schema_folders import local_schema_base

DEFAULT_VERSION = "2025-2"

DEPRECATED_VERSIONS: dict[str, dict[str, str]] = {
    "2021-2": {"deprecated_date": "2026-02-13", "reason": "Pre-2023 versions no longer supported"},
    "2018": {"deprecated_date": "2026-02-13", "reason": "Pre-2023 versions no longer supported"},
    "2018-2": {"deprecated_date": "2026-02-13", "reason": "Pre-2023 versions no longer supported"},
    "2016": {"deprecated_date": "2026-02-13", "reason": "Pre-2023 versions no longer supported"},
    "2016-1": {"deprecated_date": "2026-02-13", "reason": "Pre-2023 versions no longer supported"},
    "3.0.0": {"deprecated_date": "2026-02-13", "reason": "Legacy 3.x versions no longer supported"},
    "3.0-dev": {"deprecated_date": "2026-02-13", "reason": "Legacy 3.x versions no longer supported"},
}

VERSION_REMAPPING = {
    "2025-1": "2025-2",  # 2025-1 doesn't exist; remap to 2025-2
}

VERSION_DISCOVERY_METADATA: dict[str, dict[str, Any]] = {
    "2025-2": {
        "discovered": "2025-11-25T00:00:00Z",
        "source": "wmo-im/iwxxm git repository",
        "source_url": "https://github.com/wmo-im/iwxxm/tree/v2025-2",
        "mirrored": True,
        "channel": "stable",
    },
    "2023-1": {
        "discovered": "2023-06-02T00:00:00Z",
        "source": "wmo-im/iwxxm git repository",
        "source_url": "https://github.com/wmo-im/iwxxm/tree/v2023-1",
        "mirrored": True,
        "channel": "stable",
    },
    "2025-2RC2": {
        "discovered": "2026-02-15T00:00:00Z",
        "source": "WMO IWXXM schema directory",
        "source_url": "https://schemas.wmo.int/iwxxm/2025-2RC2/",
        "mirrored": False,
        "channel": "rc",
    },
    "2025-2RC1": {
        "discovered": "2026-02-10T00:00:00Z",
        "source": "WMO IWXXM schema directory",
        "source_url": "https://schemas.wmo.int/iwxxm/2025-2RC1/",
        "mirrored": False,
        "channel": "rc",
    },
}

SUPPORTED_VERSIONS: dict[str, dict[str, Any]] = {
    "2025-2": {
        "name": "IWXXM 2025-2",
        "release_date": "2025-11-25",
        "wmo_amendment": 82,
        "namespace_uri": "http://icao.int/iwxxm/2025-2",
        "schema_url": "https://schemas.wmo.int/iwxxm/2025-2/iwxxm.xsd",
        "local_schema_base": local_schema_base(version="2025-2"),
        "schema_file": "iwxxm.xsd",
        "schematron_file": "rule/iwxxm.sch",
        "codelists_dir": "rule",
        "has_measures_xsd": False,
        "split_nil_codelists": True,
        "status": "latest",
        "breaking_changes_from_prior": {
            "2023-1": [
                {
                    "element": "iwxxm:runwayState",
                    "xpath": ".//iwxxm:runwayState",
                    "action": "remove",
                    "reason": "Runway state removed from METAR product in 2025-2",
                },
                {
                    "element": "iwxxm:AerodromeRunwayState",
                    "xpath": ".//iwxxm:AerodromeRunwayState",
                    "action": "remove",
                    "reason": "Runway state complex type removed",
                },
            ]
        },
    },
    "2023-1": {
        "name": "IWXXM 2023-1",
        "release_date": "2023-06-02",
        "wmo_amendment": 78,
        "namespace_uri": "http://icao.int/iwxxm/2023-1",
        "schema_url": "https://schemas.wmo.int/iwxxm/2023-1/iwxxm.xsd",
        "local_schema_base": local_schema_base(version="2023-1"),
        "schema_file": "iwxxm.xsd",
        "schematron_file": "rule/iwxxm.sch",
        "codelists_dir": "rule",
        "has_measures_xsd": True,
        "split_nil_codelists": False,
        "status": "previous",
        "breaking_changes_from_prior": {},
    },
}

RC_VERSIONS: dict[str, dict[str, Any]] = {
    "2025-2RC2": {
        "name": "IWXXM 2025-2 RC2",
        "release_date": "2026-02-15",  # Current date (detected)
        "wmo_amendment": 82,
        "namespace_uri": "http://icao.int/iwxxm/2025-2",
        "schema_url": "https://schemas.wmo.int/iwxxm/2025-2RC2/iwxxm.xsd",
        "local_schema_base": local_schema_base(version="2025-2RC2"),
        "schema_file": "iwxxm.xsd",
        "schematron_file": "rule/iwxxm.sch",
        "codelists_dir": "rule",
        "has_measures_xsd": False,
        "split_nil_codelists": True,
        "status": "rc",
        "base_version": "2025-2",
        "promoted_to_stable": None,
        "breaking_changes_from_prior": {},
    },
    "2025-2RC1": {
        "name": "IWXXM 2025-2 RC1",
        "release_date": "2026-02-10",  # Estimated
        "wmo_amendment": 82,
        "namespace_uri": "http://icao.int/iwxxm/2025-2",
        "schema_url": "https://schemas.wmo.int/iwxxm/2025-2RC1/iwxxm.xsd",
        "local_schema_base": local_schema_base(version="2025-2RC1"),
        "schema_file": "iwxxm.xsd",
        "schematron_file": "rule/iwxxm.sch",
        "codelists_dir": "rule",
        "has_measures_xsd": False,
        "split_nil_codelists": True,
        "status": "rc",
        "base_version": "2025-2",
        "promoted_to_stable": None,
        "breaking_changes_from_prior": {},
    },
}

SUPPORTED_VERSIONS_BY_CHANNEL: dict[str, list[str]] = {
    "stable": list(SUPPORTED_VERSIONS.keys()),
    "rc": list(RC_VERSIONS.keys()),
    "all": list(SUPPORTED_VERSIONS.keys()) + list(RC_VERSIONS.keys()),
}

ALL_VERSIONS: dict[str, dict[str, Any]] = {**SUPPORTED_VERSIONS, **RC_VERSIONS}

VALID_VERSION_STRINGS = list(ALL_VERSIONS.keys())
