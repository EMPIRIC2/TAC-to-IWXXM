"""IWXXM versions that this app knows, their settings, and their schema files."""

from .channels import get_version_channel, get_versions_by_channel, is_rc_version, register_rc_version
from .lookup import (
    VersionDeprecatedError,
    get_all_versions_with_metadata,
    get_breaking_changes,
    get_namespace_uri,
    get_schema_url,
    get_supported_versions,
    get_version_config,
    get_version_discovery_date,
    is_version_supported,
    normalize_version,
)
from .releases import (
    ALL_VERSIONS,
    DEFAULT_VERSION,
    DEPRECATED_VERSIONS,
    RC_VERSIONS,
    SUPPORTED_VERSIONS,
    SUPPORTED_VERSIONS_BY_CHANNEL,
    VALID_VERSION_STRINGS,
    VERSION_DISCOVERY_METADATA,
    VERSION_REMAPPING,
)
from .schema_files import resolve_schema_file
from .schema_folders import PROJECT_ROOT

__all__ = [
    "ALL_VERSIONS",
    "DEFAULT_VERSION",
    "DEPRECATED_VERSIONS",
    "PROJECT_ROOT",
    "RC_VERSIONS",
    "SUPPORTED_VERSIONS",
    "SUPPORTED_VERSIONS_BY_CHANNEL",
    "VALID_VERSION_STRINGS",
    "VERSION_DISCOVERY_METADATA",
    "VERSION_REMAPPING",
    "VersionDeprecatedError",
    "get_all_versions_with_metadata",
    "get_breaking_changes",
    "get_namespace_uri",
    "get_schema_url",
    "get_supported_versions",
    "get_version_channel",
    "get_version_config",
    "get_version_discovery_date",
    "get_versions_by_channel",
    "is_rc_version",
    "is_version_supported",
    "normalize_version",
    "register_rc_version",
    "resolve_schema_file",
]
