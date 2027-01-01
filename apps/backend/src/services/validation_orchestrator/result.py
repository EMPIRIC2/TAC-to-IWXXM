"""Results of the validation layers."""

from dataclasses import dataclass, field

from ...schemas.validation import (
    CodelistValidationResult,
    GMLValidationResult,
    SchematronValidationResult,
    ValidationIssue,
    ValidationLayer,
    ValidationResult,
    XSDValidationResult,
)

ValidationOutcome = (
    ValidationResult | XSDValidationResult | SchematronValidationResult | GMLValidationResult | CodelistValidationResult
)


@dataclass
class ComprehensiveValidationResult:
    """Outcome of all layers that ran for one report.

    Attributes
    ----------
    is_valid : bool
        True when no layer failed.
    layers_run : list[ValidationLayer]
        Layers that ran, in order.
    layers_passed : list[ValidationLayer]
        Layers without errors.
    layers_failed : list[ValidationLayer]
        Layers with errors, and layers that raised.
    all_issues : list[ValidationIssue]
        Every issue of every layer.
    issues_by_layer : dict[ValidationLayer, list[ValidationIssue]]
        The same issues for each layer.
    version : str
        IWXXM version that was checked.
    stopped_at_layer : ValidationLayer | None
        Layer that ended the run early, or None.
    """

    is_valid: bool
    layers_run: list[ValidationLayer]
    layers_passed: list[ValidationLayer]
    layers_failed: list[ValidationLayer]
    all_issues: list[ValidationIssue]
    issues_by_layer: dict[ValidationLayer, list[ValidationIssue]] = field(default_factory=dict)
    version: str = ""
    stopped_at_layer: ValidationLayer | None = None

    @property
    def passed(self) -> bool:
        """Second name of ``is_valid``.

        Returns
        -------
        bool
            True when no layer failed.
        """
        return self.is_valid
