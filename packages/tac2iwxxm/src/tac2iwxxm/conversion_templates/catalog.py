"""List, get and copy the templates that come with the package."""

from __future__ import annotations

from tac2iwxxm.models import ConversionTemplate, Slot


def _builtin_catalog() -> dict[str, ConversionTemplate]:
    """
    Internal helper ``_builtin_catalog``.

    Returns
    -------
    dict[str, ConversionTemplate]
        Return value.
    """
    wind = ConversionTemplate(
        id="CV.WIND",
        name="Wind group",
        access="first_party",
        iwxxm_block="iwxxm:WindObservation",
        sample="18012G20KT",
        profiles=("ICAO_2025",),
        slots=(
            Slot("ddd", "direction", "digits", digits=3, iwxxm_field="WindObservation / direction"),
            Slot("ff", "speed", "digits", digits=2, iwxxm_field="WindObservation / speed"),
            Slot(
                "gust",
                "gust",
                "digits",
                optional=True,
                digits=2,
                literal="G",
                iwxxm_field="WindObservation / gust",
            ),
            Slot(
                "uom",
                "unit",
                "unit",
                enum_values="KT|MPS",
                iwxxm_field="@uom on speed/gust",
            ),
        ),
    )
    cloud = ConversionTemplate(
        id="CV.CLOUD",
        name="Cloud layer",
        access="first_party",
        iwxxm_block="iwxxm:AerodromeCloudLayer",
        sample="FEW050",
        profiles=("ICAO_2025",),
        slots=(
            Slot(
                "amt",
                "amount",
                "enum",
                enum_values="FEW|SCT|BKN|OVC",
                iwxxm_field="AerodromeCloudLayer / amount",
            ),
            Slot(
                "hhh",
                "height",
                "digits",
                digits=3,
                iwxxm_field="AerodromeCloudLayer / base (x100 ft)",
            ),
        ),
    )
    vis = ConversionTemplate(
        id="CV.VIS",
        name="Visibility",
        access="first_party",
        iwxxm_block="iwxxm:AerodromeHorizontalVisibility",
        sample="10SM",
        profiles=("ICAO_2025",),
        slots=(
            Slot(
                "vv",
                "visibility",
                "digits",
                digits=2,
                iwxxm_field="AerodromeHorizontalVisibility / prevailing",
            ),
            Slot("uom", "unit", "unit", enum_values="SM|M", iwxxm_field="@uom"),
        ),
    )
    return {t.id: t for t in (wind, cloud, vis)}


FIRST_PARTY_TEMPLATES: dict[str, ConversionTemplate] = _builtin_catalog()


def list_first_party_templates() -> list[ConversionTemplate]:
    """
    Return built-in first-party conversion templates.

    Returns
    -------
    list[ConversionTemplate]
        Built-in first-party conversion templates.
    """
    return list(FIRST_PARTY_TEMPLATES.values())


def get_first_party_template(template_id: str) -> ConversionTemplate | None:
    """
    Return a first-party template by id, or ``None``.

    Parameters
    ----------
    template_id : str
        Template id.

    Returns
    -------
    ConversionTemplate | None
        A first-party template by id, or ``None``.
    """
    return FIRST_PARTY_TEMPLATES.get(template_id)


def fork_first_party(template_id: str, *, new_id: str, name: str | None = None) -> ConversionTemplate:
    """
    Fork a first-party template into a custom template object (not persisted).

    Parameters
    ----------
    template_id : str
        Template id.

    new_id : str
        Id for the forked template.

    name : str | None, optional
        Display name. ``None`` keeps the source name.

    Returns
    -------
    ConversionTemplate
        A first-party template into a custom template object (not persisted).

    Raises
    ------
    KeyError
        If ``template_id`` is not a known first-party id.
    """
    base = FIRST_PARTY_TEMPLATES.get(template_id)
    if base is None:
        raise KeyError(template_id)
    return ConversionTemplate(
        id=new_id,
        name=name or f"{base.name} (custom)",
        access="custom",
        iwxxm_block=base.iwxxm_block,
        slots=base.slots,
        sample=base.sample,
        profiles=base.profiles,
        comments=base.comments,
        fork_of=base.id,
    )


__all__ = ["fork_first_party", "get_first_party_template", "list_first_party_templates"]
