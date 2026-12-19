"""Why sentences for ``scripts/rules/build_rule_examples.py``."""

from __future__ import annotations

import difflib
import re

from tac_validate.issue_registry import format_operator_message

WHY_LEN = 160
_REF_TAIL = re.compile(
    r"(?:\s+-\s+(?:A\d-\d\b.*|App \d.*|FAQ .*|FMH-1.*|Guidance .*|A\d .*|A\d-\d.*"
    r"|ca_eccc profile awareness|iwxxm_us profile awareness|MAN(?:OBS|AIR) CA overlay)"
    r"|\s+\(info\)|\s+ICAO)$"
)
_DAMAGED = re.compile(r"'[^']*\s'|\(\w* \)|\bas(?: [A-Z])?$|uses because")
_TOKEN = re.compile(r"[^\s=]+|=")


def _quote(tokens: list[str]) -> str:
    """
    Quote a token run for a why sentence.

    Parameters
    ----------
    tokens : list[str]
        Tokens.

    Returns
    -------
    str
        Quoted text.
    """
    return '"' + " ".join(tokens) + '"'


def edit_why(fail: str, passed: str) -> str | None:
    """
    Describe the token edit from ``fail`` to ``passed`` in one sentence.

    Parameters
    ----------
    fail : str
        Failing TAC.
    passed : str
        Passing TAC.

    Returns
    -------
    str or None
        Sentence, or None when the edit is too large to describe briefly.
    """
    old, new = _TOKEN.findall(fail), _TOKEN.findall(passed)
    ops = [
        op
        for op in difflib.SequenceMatcher(None, old, new).get_opcodes()
        if op[0] != "equal"
    ]
    removed = [t for op in ops for t in old[op[1] : op[2]]]
    added = [t for op in ops for t in new[op[3] : op[4]]]
    if removed and sorted(removed) == sorted(added):
        return f"Same report with {_quote(removed)} moved to the right place, so the rule does not fire."
    parts: list[str] = []
    for tag, i1, i2, j1, j2 in ops:
        if tag == "replace":
            parts.append(f"{_quote(new[j1:j2])} in place of {_quote(old[i1:i2])}")
        elif tag == "delete":
            parts.append(f"no {_quote(old[i1:i2])}")
        else:
            parts.append(f"{_quote(new[j1:j2])} added")
    text = " and ".join(parts)
    if not parts or len(parts) > 2 or len(text) > 110:
        return None
    return f"Same report with {text}, so the rule does not fire."


def short_why(message: str, template: str, product: str) -> str:
    """
    Trim a rendered lint message to one plain sentence.

    Research references (``- A5-1 #3``) and profile notes are cut. When the
    rendered message lost a token (for example ``'FEW020 '`` with the ``///``
    gone) the registry template sentence is used instead.

    Parameters
    ----------
    message : str
        Rendered lint message.
    template : str
        Registry ``message_template`` for the code.
    product : str
        Product the example was linted as.

    Returns
    -------
    str
        Short sentence.
    """
    text = _REF_TAIL.sub("", " ".join(message.split())).strip()
    if _DAMAGED.search(text):
        text = format_operator_message(template, product=product)
    match = re.search(r"(?<=[.!?])\s", text)
    first = text[: match.start()] if match else text
    if len(first) > WHY_LEN:
        first = first[: WHY_LEN - 3].rsplit(" ", 1)[0] + "..."
    return first
