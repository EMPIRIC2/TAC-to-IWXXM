"""Find the repository root and the schema folder of a version."""

import os
from pathlib import Path


def _versioned_schema_dir(root: Path, version: str) -> Path:
    """Give the schema folder of one version: in ``vendor/`` when it exists, else in ``schemas/``.

    Parameters
    ----------
    root : Path
        Root of the repository.
    version : str
        IWXXM version, such as ``2025-2``.

    Returns
    -------
    Path
        Folder, which can be missing.
    """
    vendor_path = root / "vendor" / "schemas" / "iwxxm" / version / "IWXXM"
    if vendor_path.exists():
        return vendor_path
    return root / "schemas" / "iwxxm" / version / "IWXXM"


def _detect_project_root() -> Path:
    """Find the folder that holds the schemas: from the environment, else in the folders above this file.

    Returns
    -------
    Path
        Root of the repository.
    """

    def has_versioned_schemas(root: Path) -> bool:
        """Say whether ``root`` holds the 2025-2 schemas.

        Parameters
        ----------
        root : Path
            Folder to check.

        Returns
        -------
        bool
            True when the 2025-2 folder exists.
        """
        return _versioned_schema_dir(root, "2025-2").exists()

    env_project_root = os.getenv("IWXXM_PROJECT_ROOT")
    if env_project_root:
        candidate = Path(env_project_root).expanduser().resolve()
        if candidate.exists() and has_versioned_schemas(candidate):
            return candidate

    env_schemas_root = os.getenv("IWXXM_SCHEMAS_ROOT")
    if env_schemas_root:
        schemas_candidate = Path(env_schemas_root).expanduser().resolve()
        if schemas_candidate.exists():
            if schemas_candidate.name == "iwxxm" and schemas_candidate.parent.name == "schemas":
                root_candidate = schemas_candidate.parent.parent
                if has_versioned_schemas(root_candidate):
                    return root_candidate
            if (schemas_candidate / "iwxxm").exists():
                root_candidate = schemas_candidate.parent
                if has_versioned_schemas(root_candidate):
                    return root_candidate

    # The folder of this package, which is as deep as a module of ``src/config``.
    package_dir = Path(__file__).resolve().parent
    parents = [package_dir.parent, *package_dir.parents]

    # Prefer roots that contain actual versioned IWXXM schema directories.
    for parent in parents:
        if has_versioned_schemas(parent):
            return parent

    # Next prefer canonical IWXXM layout (vendor snapshot or legacy symlink).
    for parent in parents:
        if (parent / "vendor" / "schemas" / "iwxxm" / "IWXXM").exists():
            return parent
        if (parent / "schemas" / "iwxxm" / "IWXXM").exists():
            return parent

    # Fallback: any vendor or legacy schemas/iwxxm folder.
    for parent in parents:
        if (parent / "vendor" / "schemas" / "iwxxm").exists():
            return parent
        if (parent / "schemas" / "iwxxm").exists():
            return parent

    return package_dir.parent.parent.parent.parent


PROJECT_ROOT = _detect_project_root()


def local_schema_base(version: str) -> Path:
    """Give the schema folder of one version in this repository.

    Parameters
    ----------
    version : str
        IWXXM version, such as ``2025-2``.

    Returns
    -------
    Path
        Folder, which can be missing.

    Examples
    --------
    >>> local_schema_base(version="2025-2").parts[-3:]
    ('iwxxm', '2025-2', 'IWXXM')
    """
    return _versioned_schema_dir(PROJECT_ROOT, version)
