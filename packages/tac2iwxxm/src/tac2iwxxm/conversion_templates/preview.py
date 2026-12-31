"""Show what a template takes from a TAC."""

from __future__ import annotations

import re

from tac2iwxxm.conversion_templates.template import compile_pattern
from tac2iwxxm.models import BridgePreview, ConversionTemplate

_WIND_RE = re.compile(r"^(\d{3})(\d{2,3})(?:G(\d{2,3}))?(KT|MPS)$", re.IGNORECASE)


def preview_bridge(
    template: ConversionTemplate,
    *,
    focus_group: str,
) -> BridgePreview:
    """
    Preview captures and an IWXXM-shaped XML sketch for a focused TAC group.

    Phase-1 ships a full parser for the first-party wind template; other templates
    return structure-only previews with ``matched=False`` when the focus group does
    not fit the wind shape. Skip-mode slots surface as ``skipped`` chips (never silent).

    Parameters
    ----------
    template : ConversionTemplate
        Conversion template.

    focus_group : str
        TAC group to preview.

    Returns
    -------
    BridgePreview
        Captures and an IWXXM-shaped XML sketch for a focused TAC group.
    """
    pattern = compile_pattern(template.slots)
    skipped = [
        {"slot": s.id, "label": s.label, "gloss": s.gloss or s.label} for s in template.slots if s.mode == "skip"
    ]
    group = (focus_group or "").strip()
    if template.id == "CV.WIND" or template.iwxxm_block == "iwxxm:WindObservation":
        m = _WIND_RE.match(group)
        if not m:
            return BridgePreview(
                template_id=template.id,
                focus_group=group,
                matched=False,
                compiled_pattern=pattern,
                xml_block="<!-- select a wind group to preview XML -->",
                skipped=skipped,
            )
        direction, speed, gust, unit = m.group(1), m.group(2), m.group(3), m.group(4).upper()
        uom = "[m/s]" if unit == "MPS" else "[kn]"
        captures = [
            {"slot": "direction", "value": direction, "field": "WindObservation / direction"},
            {"slot": "speed", "value": f"{speed} ({uom})", "field": "WindObservation / speed"},
            {
                "slot": "gust",
                "value": gust or "(absent)",
                "field": "WindObservation / gust",
            },
            {"slot": "unit", "value": f"{unit} → {uom}", "field": "@uom on speed/gust"},
        ]
        lines = [
            "<iwxxm:WindObservation>",
            f'  <iwxxm:direction uom="deg">{direction}</iwxxm:direction>',
            f'  <iwxxm:speed uom="{uom}">{speed}</iwxxm:speed>',
        ]
        if gust:
            lines.append(f'  <iwxxm:gustSpeed uom="{uom}">{gust}</iwxxm:gustSpeed>')
        else:
            lines.append("  <!-- gust omitted (optional slot absent) -->")
        lines.append("</iwxxm:WindObservation>")
        return BridgePreview(
            template_id=template.id,
            focus_group=group,
            matched=True,
            captures=captures,
            xml_block="\n".join(lines),
            compiled_pattern=pattern,
            skipped=skipped,
        )
    return BridgePreview(
        template_id=template.id,
        focus_group=group,
        matched=False,
        compiled_pattern=pattern,
        xml_block=f"<!-- structure preview for {template.iwxxm_block}; group={group!r} -->",
        skipped=skipped,
    )


__all__ = ["preview_bridge"]
