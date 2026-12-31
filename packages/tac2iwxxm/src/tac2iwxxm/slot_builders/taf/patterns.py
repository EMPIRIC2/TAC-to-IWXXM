"""Regular expressions and tables that several modules use."""

from __future__ import annotations

# Periods are optional so malformed Caribbean TEMPO/BECMG still delimit change
# groups (conditions must not collapse into base / prior BECMG).
CHANGE_TOKEN = (
    r"(?:"
    r"(?:PROB(?:30|40)\s+)?(?:TEMPO|EMPO)(?:\s+\d{4}/\d{4})?"
    r"|BECMG(?:\s+\d{4}/\d{4})?"
    r"|INTER(?:\s+\d{4}/\d{4})?"
    r"|FM\d{6}"
    r"|PROB(?:30|40)(?:\s+\d{4}/\d{4})?"
    r")"
)


__all__ = ["CHANGE_TOKEN"]
