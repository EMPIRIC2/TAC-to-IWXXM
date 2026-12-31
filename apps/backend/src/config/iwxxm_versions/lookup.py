"""Look up the settings of one IWXXM version."""

from typing import Any

from .releases import (
    ALL_VERSIONS,
    DEFAULT_VERSION,
    DEPRECATED_VERSIONS,
    VALID_VERSION_STRINGS,
    VERSION_DISCOVERY_METADATA,
    VERSION_REMAPPING,
)


class VersionDeprecatedError(ValueError):
    """The version is known but no longer supported.

    Attributes
    ----------
    args : tuple[object, ...]
        The message.
    """

    pass


def normalize_version(version: str) -> str:
    """Clean up a version from user input. An empty value gives the default version.

    Parameters
    ----------
    version : str
        Version as it was typed.

    Returns
    -------
    str
        Version without spaces, with old names replaced.

    Examples
    --------
    >>> normalize_version(version=" 2025-1 ")
    '2025-2'
    """
    if not version:
        return DEFAULT_VERSION

    # Strip whitespace and check again
    version = str(version).strip()
    if not version:
        return DEFAULT_VERSION

    # Apply remapping if exists
    if version in VERSION_REMAPPING:
        return VERSION_REMAPPING[version]

    return version


def get_version_config(version: str) -> dict[str, Any]:
    """Give the settings of one version.

    Parameters
    ----------
    version : str
        IWXXM version, such as ``2025-2``.

    Returns
    -------
    dict[str, Any]
        Entry of ``ALL_VERSIONS``.

    Raises
    ------
    VersionDeprecatedError
        The version is no longer supported.
    ValueError
        The version is not known.

    Examples
    --------
    >>> get_version_config(version="2025-2")["schema_file"]
    'iwxxm.xsd'
    """
    # Check if version is deprecated FIRST (immediate rejection)
    if version in DEPRECATED_VERSIONS:
        dep_info = DEPRECATED_VERSIONS[version]
        raise VersionDeprecatedError(
            f"IWXXM version '{version}' is no longer supported as of "
            f"{dep_info['deprecated_date']}. {dep_info['reason']}. "
            f"Supported versions: {VALID_VERSION_STRINGS}"
        )

    # Normalize version (handle remapping)
    normalized = normalize_version(version)

    # Check again after normalization
    if normalized in DEPRECATED_VERSIONS:
        dep_info = DEPRECATED_VERSIONS[normalized]
        raise VersionDeprecatedError(
            f"IWXXM version '{normalized}' is no longer supported as of "
            f"{dep_info['deprecated_date']}. {dep_info['reason']}. "
            f"Supported versions: {VALID_VERSION_STRINGS}"
        )

    # Check both stable and RC versions
    if normalized not in ALL_VERSIONS:
        raise ValueError(f"IWXXM version '{version}' is not supported. Supported versions: {VALID_VERSION_STRINGS}")

    return ALL_VERSIONS[normalized]


def get_supported_versions() -> list[str]:
    """List every version that can be used, stable ones first.

    Returns
    -------
    list[str]
        The shared list ``VALID_VERSION_STRINGS``.

    Examples
    --------
    >>> get_supported_versions()[:2]
    ['2025-2', '2023-1']
    """
    return VALID_VERSION_STRINGS


def is_version_supported(version: str) -> bool:
    """Say whether a version can be used.

    Parameters
    ----------
    version : str
        IWXXM version, such as ``2025-2``.

    Returns
    -------
    bool
        True when ``get_version_config`` accepts it.

    Examples
    --------
    >>> is_version_supported(version="2025-2"), is_version_supported(version="2016")
    (True, False)
    """
    try:
        normalize_version(version)
        get_version_config(version)
        return True
    except (ValueError, KeyError):
        return False


def get_namespace_uri(version: str) -> str:
    """Give the XML namespace of one version.

    Parameters
    ----------
    version : str
        IWXXM version, such as ``2025-2``.

    Returns
    -------
    str
        Namespace address.

    Examples
    --------
    >>> get_namespace_uri(version="2025-2")
    'http://icao.int/iwxxm/2025-2'
    """
    config = get_version_config(version)
    return config["namespace_uri"]


def get_schema_url(version: str) -> str:
    """Give the public address of the schema of one version.

    Parameters
    ----------
    version : str
        IWXXM version, such as ``2025-2``.

    Returns
    -------
    str
        Address at schemas.wmo.int.

    Examples
    --------
    >>> get_schema_url(version="2025-2")
    'https://schemas.wmo.int/iwxxm/2025-2/iwxxm.xsd'
    """
    config = get_version_config(version)
    return config["schema_url"]


def get_breaking_changes(from_version: str, to_version: str) -> list[dict[str, Any]]:
    """List what must change in a document that moves from one version to another.

    Parameters
    ----------
    from_version : str
        Version of the document.
    to_version : str
        Version it moves to.

    Returns
    -------
    list[dict[str, Any]]
        Changes with their XPath and action.

    Examples
    --------
    >>> get_breaking_changes(from_version="2023-1", to_version="2025-2")[0]["action"]
    'remove'
    """
    to_config = get_version_config(to_version)
    changes = to_config.get("breaking_changes_from_prior", {})

    return changes.get(from_version, [])


def get_version_discovery_date(version: str) -> str:
    """Give the day on which a version was found.

    Parameters
    ----------
    version : str
        IWXXM version, such as ``2025-2``.

    Returns
    -------
    str
        ISO 8601 time, or empty text when it is not known.

    Examples
    --------
    >>> get_version_discovery_date(version="2023-1")
    '2023-06-02T00:00:00Z'
    """
    metadata = VERSION_DISCOVERY_METADATA.get(version, {})
    return metadata.get("discovered", "")


def get_all_versions_with_metadata() -> dict[str, dict[str, Any]]:
    """Give every version with its settings and where it was found.

    Returns
    -------
    dict[str, dict[str, Any]]
        Settings of each version, with ``discovery_metadata`` added.

    Examples
    --------
    >>> get_all_versions_with_metadata()["2025-2"]["discovery_metadata"]["channel"]
    'stable'
    """
    result: dict[str, Any] = {}
    for version, config in ALL_VERSIONS.items():
        result[version] = {**config, "discovery_metadata": VERSION_DISCOVERY_METADATA.get(version, {})}
    return result
