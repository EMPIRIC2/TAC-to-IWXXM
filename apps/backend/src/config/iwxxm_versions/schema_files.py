"""Find the schema files of a version on disk."""

from pathlib import Path

from .lookup import get_version_config
from .schema_folders import PROJECT_ROOT


def resolve_schema_file(version: str, file_type: str = "xsd") -> Path:
    """Give the path of the schema, the Schematron rules, or the code lists of one version.

    Parameters
    ----------
    version : str
        IWXXM version, such as ``2025-2``.
    file_type : str
        ``xsd``, ``schematron``, or ``codelists``.

    Returns
    -------
    Path
        File or folder that exists.

    Raises
    ------
    ValueError
        The version or the file type is not known.
    FileNotFoundError
        The file is missing, also in the folder without a version.

    Examples
    --------
    >>> resolve_schema_file(version="2025-2", file_type="xsd").name
    'iwxxm.xsd'
    """
    config = get_version_config(version)

    if file_type == "xsd":
        filepath = config["local_schema_base"] / config["schema_file"]
    elif file_type == "schematron":
        filepath = config["local_schema_base"] / config["schematron_file"]
    elif file_type == "codelists":
        filepath = config["local_schema_base"] / config["codelists_dir"]
    else:
        raise ValueError(f"Unknown file type: {file_type}")

    if not filepath.exists():
        fallback_bases = [
            PROJECT_ROOT / "vendor" / "schemas" / "iwxxm" / "IWXXM",
            PROJECT_ROOT / "schemas" / "iwxxm" / "IWXXM",
        ]
        for fallback_base in fallback_bases:
            if file_type == "xsd":
                fallback_path = fallback_base / config["schema_file"]
            elif file_type == "schematron":
                fallback_path = fallback_base / config["schematron_file"]
            else:
                # codelists (only remaining type after outer validation)
                fallback_path = fallback_base / config["codelists_dir"]

            if fallback_path.exists():
                return fallback_path

        raise FileNotFoundError(
            f"Schema file not found: {filepath}. Run vendor sync or set IWXXM_SCHEMAS_ROOT to vendor/schemas/iwxxm."
        )

    return filepath
