"""Build conversion templates and compile their patterns."""

from __future__ import annotations

from typing import Any, Literal, cast

from tac2iwxxm.models import ConversionTemplate, Slot, SlotMode


def slot_from_dict(raw: dict[str, Any]) -> Slot:
    """
    Build a :class:`Slot` from a JSON-like mapping.

    Parameters
    ----------
    raw : dict[str, Any]
        JSON-like slot mapping.

    Returns
    -------
    Slot
        A :class:`Slot` from a JSON-like mapping.
    """
    mode_raw = str(raw.get("mode") or "convert")
    mode: SlotMode = (
        "decode_only"
        if mode_raw in {"decode_only", "decode-only", "decode"}
        else "skip"
        if mode_raw == "skip"
        else "convert"
    )
    return Slot(
        id=str(raw["id"]),
        label=str(raw.get("label") or raw["id"]),
        type=raw["type"],  # type: ignore[arg-type]
        optional=bool(raw.get("optional", False)),
        digits=int(raw["digits"]) if raw.get("digits") is not None else None,
        enum_values=raw.get("enum_values") or raw.get("enumValues"),
        literal=raw.get("literal"),
        iwxxm_field=str(raw.get("iwxxm_field") or raw.get("iwxxmField") or ""),
        mode=mode,
        gloss=str(raw.get("gloss") or ""),
    )


def template_from_dict(raw: dict[str, Any]) -> ConversionTemplate:
    """
    Build a :class:`ConversionTemplate` from a JSON-like mapping.

    Parameters
    ----------
    raw : dict[str, Any]
        JSON-like template mapping.

    Returns
    -------
    ConversionTemplate
        A :class:`ConversionTemplate` from a JSON-like mapping.
    """
    slots_raw: list[Any] = list(raw.get("slots") or [])
    parsed_slots: list[Slot] = []
    for item in slots_raw:
        if isinstance(item, Slot):
            parsed_slots.append(item)
        elif isinstance(item, dict):
            typed_item = cast(dict[str, Any], item)
            parsed_slots.append(slot_from_dict(typed_item))
    profiles_raw = raw.get("profiles") or ()
    profiles: tuple[str, ...] = tuple(str(p) for p in profiles_raw)
    access_raw = raw.get("access") or "custom"
    access: Literal["first_party", "custom"] = "first_party" if access_raw == "first_party" else "custom"
    return ConversionTemplate(
        id=str(raw["id"]),
        name=str(raw.get("name") or raw["id"]),
        access=access,
        iwxxm_block=str(raw.get("iwxxm_block") or raw.get("iwxxmBlock") or "(omit)"),
        slots=tuple(parsed_slots),
        sample=str(raw.get("sample") or ""),
        profiles=profiles,
        comments=str(raw.get("comments") or ""),
        fork_of=(str(raw["fork_of"]) if raw.get("fork_of") else None)
        or (str(raw["forkOf"]) if raw.get("forkOf") else None),
    )


def compile_pattern(slots: list[Slot] | tuple[Slot, ...]) -> str:
    """
    Compile slots to a secondary pattern string (not the default authoring UI).

    Parameters
    ----------
    slots : list[Slot] | tuple[Slot, ...]
        Ordered template slots.

    Returns
    -------
    str
        Secondary pattern string.
    """
    parts: list[str] = []
    for s in slots:
        if s.mode == "skip":
            continue
        if s.type == "literal":
            parts.append(s.literal or "")
            continue
        if s.type in {"unit", "enum"}:
            body = f"{{{s.id}{'?' if s.optional else ''}:{s.enum_values or '…'}}}"
            parts.append(f"{s.literal or ''}{body}")
            continue
        if s.type == "digits":
            parts.append(f"{s.literal or ''}{{{s.id}{'?' if s.optional else ''}:d{s.digits or 2}}}")
            continue
        parts.append(f"{{{s.id}{'?' if s.optional else ''}:{s.type}}}")
    return "".join(parts)


def reorder_slots(
    slots: list[Slot] | tuple[Slot, ...],
    from_id: str,
    to_id: str,
) -> tuple[Slot, ...]:
    """
    Reorder slots by moving ``from_id`` onto ``to_id``'s index.

    Parameters
    ----------
    slots : list[Slot] | tuple[Slot, ...]
        Ordered template slots.

    from_id : str
        Slot id to move.

    to_id : str
        Slot id whose index is the destination.

    Returns
    -------
    tuple[Slot, ...]
        Slots with ``from_id`` placed at ``to_id``'s index.
    """
    items = list(slots)
    from_i = next((i for i, s in enumerate(items) if s.id == from_id), -1)
    to_i = next((i for i, s in enumerate(items) if s.id == to_id), -1)
    if from_i < 0 or to_i < 0 or from_i == to_i:
        return tuple(items)
    item = items.pop(from_i)
    items.insert(to_i, item)
    return tuple(items)


__all__ = ["compile_pattern", "reorder_slots", "slot_from_dict", "template_from_dict"]
