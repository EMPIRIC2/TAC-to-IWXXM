"""Read the TAC quality policies from YAML."""

from __future__ import annotations

import os
from collections.abc import Mapping
from importlib import resources
from pathlib import Path
from typing import Any, cast

import yaml

from tac_validate.policy.models import ENV_POLICY_DIR, PolicyDocument, PolicyError, PolicyLifecycle

_SEVERITIES = frozenset({"error", "warning", "info"})


def _as_str_list(value: object) -> tuple[str, ...]:
    """Read a YAML list of texts."""
    if value is None:
        return ()
    if not isinstance(value, list):
        msg = "expected a list of strings"
        raise PolicyError(msg)
    out: list[str] = []
    for item in cast(list[object], value):
        if not isinstance(item, str) or not item.strip():
            msg = "list entries must be non-empty strings"
            raise PolicyError(msg)
        out.append(item.strip())
    return tuple(out)


def _as_severity_map(value: object) -> dict[str, str]:
    """Read the severity that a policy gives to each issue code."""
    if value is None:
        return {}
    if not isinstance(value, dict):
        msg = "severity must be a mapping"
        raise PolicyError(msg)
    out: dict[str, str] = {}
    for key, raw in cast(dict[object, object], value).items():
        if not isinstance(key, str) or not key.strip():
            msg = "severity keys must be non-empty strings"
            raise PolicyError(msg)
        if not isinstance(raw, str) or raw.strip() not in _SEVERITIES:
            msg = f"severity[{key!r}] must be one of {sorted(_SEVERITIES)}"
            raise PolicyError(msg)
        out[key.strip()] = raw.strip()
    return out


def _parse_document(data: Mapping[str, Any], *, source_path: str | None) -> PolicyDocument:
    """Read a policy from the parsed YAML."""
    schema_raw = data.get("schema_version", 1)
    if not isinstance(schema_raw, int) or schema_raw < 1:
        msg = "schema_version must be a positive integer"
        raise PolicyError(msg)
    pid = data.get("id")
    if not isinstance(pid, str) or not pid.strip():
        msg = "id is required"
        raise PolicyError(msg)
    life_raw = data.get("lifecycle", "draft")
    if life_raw not in ("draft", "activated"):
        msg = "lifecycle must be draft or activated"
        raise PolicyError(msg)
    lifecycle: PolicyLifecycle = "activated" if life_raw == "activated" else "draft"
    product_raw = data.get("product")
    product: str | None
    if product_raw is None or product_raw == "":
        product = None
    elif isinstance(product_raw, str):
        product = product_raw.strip().lower()
    else:
        msg = "product must be a string when set"
        raise PolicyError(msg)
    return PolicyDocument(
        schema_version=schema_raw,
        id=pid.strip(),
        lifecycle=lifecycle,
        product=product,
        extends=_as_str_list(data.get("extends")),
        select=_as_str_list(data.get("select")),
        ignore=_as_str_list(data.get("ignore")),
        profiles=_as_str_list(data.get("profiles")),
        severity=_as_severity_map(data.get("severity")),
        preview=_as_str_list(data.get("preview")),
        detectors=_as_str_list(data.get("detectors")),
        source_path=source_path,
    )


def _load_yaml_mapping(text: str, *, source_path: str | None) -> PolicyDocument:
    """Read a policy from YAML text."""
    raw = yaml.safe_load(text)
    if not isinstance(raw, dict):
        msg = "policy root must be a mapping"
        raise PolicyError(msg)
    return _parse_document(cast(Mapping[str, Any], raw), source_path=source_path)


def load_policy(path: Path | str) -> PolicyDocument:
    """
    Load one TAC quality policy YAML file.

    Parameters
    ----------
    path : Path or str
        Filesystem path to a policy document.

    Returns
    -------
    PolicyDocument
        Parsed policy (not yet resolved / activated).

    """
    file_path = Path(path)
    return _load_yaml_mapping(
        file_path.read_text(encoding="utf-8"),
        source_path=str(file_path),
    )


def load_policy_catalog(profile: str | None = None) -> dict[str, PolicyDocument]:
    """
    Load builtin policies plus optional ``TAC_VALIDATE_POLICY_DIR`` overlays.

    An overlay with ``extends`` layers onto that builtin for the profile ids in
    its header. Omitting ``profile`` leaves those layers off. A new policy id
    with no ``extends`` is added for every profile.


    Parameters
    ----------
    profile : str or None, optional
        Profile id. By default ``None``.

    Returns
    -------
    dict[str, PolicyDocument]
        Load builtin policies plus optional ``TAC_VALIDATE_POLICY_DIR`` overlays.
    """
    catalog: dict[str, PolicyDocument] = {}
    policies_root = resources.files("tac_validate").joinpath("data", "policies")
    for entry in policies_root.iterdir():
        name = entry.name
        if name.endswith((".yaml", ".yml")):
            text = entry.read_text(encoding="utf-8")
            doc = _load_yaml_mapping(text, source_path=f"builtin:{name}")
            catalog[doc.id] = doc

    overlay = os.environ.get(ENV_POLICY_DIR, "").strip()
    if overlay:
        overlay_path = Path(overlay)
        if overlay_path.is_dir():
            for path in sorted(overlay_path.glob("*.yaml")) + sorted(overlay_path.glob("*.yml")):
                doc = load_policy(path)
                layered = _take_policy_overlay(doc, catalog, profile=profile)
                if layered is None:
                    continue
                catalog[layered.id] = layered
    return catalog


def _layer_policy(parent: PolicyDocument, child: PolicyDocument) -> PolicyDocument:
    """Lay a child policy over its parent."""
    select = child.select if child.select else parent.select
    ignore = tuple(dict.fromkeys((*parent.ignore, *child.ignore)))
    severity = dict(parent.severity)
    severity.update(dict(child.severity))
    preview = tuple(dict.fromkeys((*parent.preview, *child.preview)))
    detectors = child.detectors if child.detectors else parent.detectors
    return PolicyDocument(
        schema_version=parent.schema_version,
        id=parent.id,
        lifecycle=parent.lifecycle,
        product=child.product if child.product is not None else parent.product,
        extends=parent.extends,
        select=select,
        ignore=ignore,
        profiles=parent.profiles,
        severity=severity,
        preview=preview,
        detectors=detectors,
        source_path=parent.source_path,
    )


def _take_policy_overlay(
    doc: PolicyDocument,
    catalog: Mapping[str, PolicyDocument],
    *,
    profile: str | None,
) -> PolicyDocument | None:
    """Return the policy to use for this overlay, or None when the profile is not in its list."""
    if not doc.extends and doc.id not in catalog:
        if doc.profiles:
            msg = f"{doc.id} profiles require extends"
            raise PolicyError(msg)
        return doc
    if len(doc.extends) != 1:
        msg = f"{doc.id} must extend one builtin"
        raise PolicyError(msg)
    if not doc.profiles:
        msg = f"{doc.id} needs a profiles list"
        raise PolicyError(msg)
    parent_id = doc.extends[0]
    if parent_id not in catalog:
        msg = f"{doc.id} extends unknown builtin {parent_id}"
        raise PolicyError(msg)
    if profile is None or profile not in doc.profiles:
        return None
    return _layer_policy(catalog[parent_id], doc)
