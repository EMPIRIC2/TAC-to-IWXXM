"""Match a TAC report against a loaded pack.

The caller passes ``iwxxm_version`` and ``profile``. This module does not
choose a pin and does not emit XML. Legacy parsers and validation stay in
``tac2iwxxm``.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

from tac_decoding.locale import ENGLISH, render_template, require_locale
from tac_decoding.models.locale import ExplanationHook
from tac_decoding.models.match import MatchBudgetError, MatchContext, MatchResult, MatchSpan
from tac_decoding.packs import Pack, Rule

MATCH_STEP_BUDGET = 10_000
_TOKEN = re.compile(r"=|[^\s=]+")

__all__ = [
    "MATCH_STEP_BUDGET",
    "MatchBudgetError",
    "MatchContext",
    "MatchResult",
    "MatchSpan",
    "match_tac",
]


def match_tac(
    tac: str,
    pack: Pack,
    *,
    context: MatchContext | None = None,
    max_steps: int = MATCH_STEP_BUDGET,
    locale: str = ENGLISH,
    hook: ExplanationHook | None = None,
    explanations: bool = True,
) -> MatchResult:
    """
    Match ``tac`` with ``pack``. The same text explains the same way on every pin.

    Parameters
    ----------
    tac : str
        TAC text.

    pack : Pack
        Decode pack.

    context : MatchContext | None, optional
        Match context.

    max_steps : int, optional
        Maximum match steps.

    locale : str, optional
        Locale code.

    hook : ExplanationHook | None, optional
        Explanation hook.

    explanations : bool, optional
        Write the explanation of each span. A caller that reads only the codes and the
        rule ids passes ``False``; each explanation is then empty.

    Returns
    -------
    MatchResult
        Match ``tac`` with ``pack``.
    """
    require_locale(locale)
    ctx = context or MatchContext()
    explain = _Explain(locale, hook or ExplanationHook(), wanted=explanations)
    if pack.layout == "stub":
        return _stub(tac, ctx)
    if pack.layout == "token_stream":
        return _match_tokens(tac, pack, ctx, max_steps, explain)
    return _match_labels(tac, pack, ctx, max_steps, explain)


@dataclass(frozen=True, slots=True)
class _Explain:
    """Internal helper ``_Explain``."""

    locale: str
    hook: ExplanationHook
    wanted: bool = True

    def __call__(self, rule: Rule, groups: tuple[str, ...] = (), value: str | None = None) -> str:
        """
        Internal helper ``__call__``.

        Parameters
        ----------
        rule : Rule
            Argument ``rule``.

        groups : tuple[str, ...], optional
            Argument ``groups``.

        value : str | None, optional
            Argument ``value``.

        Returns
        -------
        str
            Return value.
        """
        if not self.wanted:
            return ""
        template = self.hook.template_for(rule.id, rule.explain)
        return render_template(template, groups, value=value, locale=self.locale)


def _result(
    ctx: MatchContext,
    spans: list[MatchSpan],
    residuals: list[MatchSpan],
    steps: int,
) -> MatchResult:
    """
    Internal helper ``_result``.

    Parameters
    ----------
    ctx : MatchContext
        Argument ``ctx``.

    spans : list[MatchSpan]
        Argument ``spans``.

    residuals : list[MatchSpan]
        Argument ``residuals``.

    steps : int
        Argument ``steps``.

    Returns
    -------
    MatchResult
        Return value.
    """
    return MatchResult(tuple(spans), tuple(residuals), steps, ctx.iwxxm_version, ctx.profile)


def _stub(tac: str, ctx: MatchContext) -> MatchResult:
    """
    Internal helper ``_stub``.

    Parameters
    ----------
    tac : str
        Argument ``tac``.

    ctx : MatchContext
        Argument ``ctx``.

    Returns
    -------
    MatchResult
        Return value.
    """
    if not tac:
        return _result(ctx, [], [], 0)
    span = MatchSpan(0, len(tac), tac, "", "")
    return _result(ctx, [], [span], 0)


def _bump(steps: int, max_steps: int) -> int:
    """
    Internal helper ``_bump``.

    Parameters
    ----------
    steps : int
        Argument ``steps``.

    max_steps : int
        Argument ``max_steps``.

    Returns
    -------
    int
        Return value.
    """
    steps += 1
    if steps > max_steps:
        msg = f"Matcher stopped after {max_steps} steps"
        raise MatchBudgetError(msg)
    return steps


def _match_tokens(
    tac: str,
    pack: Pack,
    ctx: MatchContext,
    max_steps: int,
    explain: _Explain,
) -> MatchResult:
    """
    Internal helper ``_match_tokens``.

    Parameters
    ----------
    tac : str
        Argument ``tac``.

    pack : Pack
        Argument ``pack``.

    ctx : MatchContext
        Argument ``ctx``.

    max_steps : int
        Argument ``max_steps``.

    explain : _Explain
        Argument ``explain``.

    Returns
    -------
    MatchResult
        Return value.
    """
    tokens = list(_TOKEN.finditer(tac))
    spans: list[MatchSpan] = []
    residuals: list[MatchSpan] = []
    index = 0
    steps = 0
    while index < len(tokens):
        matched, consumed, steps = _take_tokens(tac, tokens, index, pack.rules, steps, max_steps, explain)
        if matched is None:
            token = tokens[index]
            residuals.append(MatchSpan(token.start(), token.end(), token.group(0), "", ""))
            index += 1
            continue
        spans.append(matched)
        index += consumed
    return _result(ctx, spans, residuals, steps)


def _take_tokens(
    tac: str,
    tokens: list[re.Match[str]],
    index: int,
    rules: tuple[Rule, ...],
    steps: int,
    max_steps: int,
    explain: _Explain,
) -> tuple[MatchSpan | None, int, int]:
    """
    Internal helper ``_take_tokens``.

    Parameters
    ----------
    tac : str
        Argument ``tac``.

    tokens : list[re.Match[str]]
        Argument ``tokens``.

    index : int
        Argument ``index``.

    rules : tuple[Rule, ...]
        Argument ``rules``.

    steps : int
        Argument ``steps``.

    max_steps : int
        Argument ``max_steps``.

    explain : _Explain
        Argument ``explain``.

    Returns
    -------
    tuple[MatchSpan | None, int, int]
        Return value.
    """
    # This loop runs for every rule at every token, so it does as little as it can: the first
    # word turns down almost every rule.
    word = tokens[index].group(0)
    for position, rule in enumerate(rules, start=steps + 1):
        if position > max_steps:
            _bump(position - 1, max_steps)
        patterns = rule.patterns
        if patterns[0].fullmatch(word) is None:
            continue
        chunk = tokens[index : index + len(patterns)]
        words = tuple(token.group(0) for token in chunk)
        if len(words) == len(patterns) and all(
            pattern.fullmatch(text) for pattern, text in zip(patterns, words, strict=True)
        ):
            break
    else:
        return None, 0, steps + len(rules)
    start = chunk[0].start()
    end = chunk[-1].end()
    span = MatchSpan(start, end, tac[start:end], explain(rule, words), rule.id)
    return span, len(words), position


def _match_labels(
    tac: str,
    pack: Pack,
    ctx: MatchContext,
    max_steps: int,
    explain: _Explain,
) -> MatchResult:
    """
    Internal helper ``_match_labels``.

    Parameters
    ----------
    tac : str
        Argument ``tac``.

    pack : Pack
        Argument ``pack``.

    ctx : MatchContext
        Argument ``ctx``.

    max_steps : int
        Argument ``max_steps``.

    explain : _Explain
        Argument ``explain``.

    Returns
    -------
    MatchResult
        Return value.
    """
    rules = tuple(sorted(pack.rules, key=lambda rule: len(rule.label), reverse=True))
    spans: list[MatchSpan] = []
    residuals: list[MatchSpan] = []
    steps = 0
    offset = 0
    for line in tac.splitlines(keepends=True):
        content = line.rstrip("\r\n")
        if content.strip():
            span, steps = _take_label(content, offset, rules, steps, max_steps, explain)
            if span is None:
                residuals.append(MatchSpan(offset, offset + len(content), content, "", ""))
            else:
                spans.append(span)
        offset += len(line)
    return _result(ctx, spans, residuals, steps)


def _take_label(
    content: str,
    offset: int,
    rules: tuple[Rule, ...],
    steps: int,
    max_steps: int,
    explain: _Explain,
) -> tuple[MatchSpan | None, int]:
    """
    Internal helper ``_take_label``.

    Parameters
    ----------
    content : str
        Argument ``content``.

    offset : int
        Argument ``offset``.

    rules : tuple[Rule, ...]
        Argument ``rules``.

    steps : int
        Argument ``steps``.

    max_steps : int
        Argument ``max_steps``.

    explain : _Explain
        Argument ``explain``.

    Returns
    -------
    tuple[MatchSpan | None, int]
        Return value.
    """
    for rule in rules:
        steps = _bump(steps, max_steps)
        matched = re.match(re.escape(rule.label) + r"\s*:\s*(.*)$", content, re.IGNORECASE)
        if matched is None:
            continue
        value = matched.group(1)
        span = MatchSpan(
            offset,
            offset + len(content),
            content,
            explain(rule, value=value),
            rule.id,
        )
        return span, steps
    return None, steps
