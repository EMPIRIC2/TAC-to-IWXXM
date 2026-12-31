"""Channels of the IWXXM versions: stable and release candidate."""

from typing import Any

from .releases import (
    ALL_VERSIONS,
    RC_VERSIONS,
    SUPPORTED_VERSIONS,
    SUPPORTED_VERSIONS_BY_CHANNEL,
    VALID_VERSION_STRINGS,
)


def is_rc_version(version: str) -> bool:
    """Say whether a version is a release candidate.

    Parameters
    ----------
    version : str
        IWXXM version, such as ``2025-2``.

    Returns
    -------
    bool
        True when it is listed as one or has ``RC`` in its name.

    Examples
    --------
    >>> is_rc_version(version="2025-2RC1")
    True
    """
    return version in RC_VERSIONS or "RC" in version.upper()


def get_version_channel(version: str) -> str:
    """Give the channel of one version.

    Parameters
    ----------
    version : str
        IWXXM version, such as ``2025-2``.

    Returns
    -------
    str
        ``stable``, ``rc``, or ``unknown``.

    Examples
    --------
    >>> get_version_channel(version="2023-1")
    'stable'
    """
    if version in SUPPORTED_VERSIONS:
        return "stable"
    elif version in RC_VERSIONS:
        return "rc"
    else:
        return "unknown"


def get_versions_by_channel(channel: str = "all") -> list[str]:
    """List the versions of one channel.

    Parameters
    ----------
    channel : str
        ``stable``, ``rc``, or ``all``.

    Returns
    -------
    list[str]
        Versions. Empty for another channel name.

    Examples
    --------
    >>> get_versions_by_channel(channel="stable")
    ['2025-2', '2023-1']
    """
    return SUPPORTED_VERSIONS_BY_CHANNEL.get(channel, [])


def register_rc_version(version: str, config: dict[str, Any]) -> None:
    """Add a release candidate to the tables of this process.

    Parameters
    ----------
    version : str
        Name, such as ``2025-2RC1``.
    config : dict[str, Any]
        Settings in the form of ``RC_VERSIONS``.
    """
    RC_VERSIONS[version] = config
    ALL_VERSIONS[version] = config
    SUPPORTED_VERSIONS_BY_CHANNEL["rc"] = list(RC_VERSIONS.keys())
    SUPPORTED_VERSIONS_BY_CHANNEL["all"] = list(ALL_VERSIONS.keys())

    # Update valid version strings
    VALID_VERSION_STRINGS.clear()
    VALID_VERSION_STRINGS.extend(ALL_VERSIONS.keys())
