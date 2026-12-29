"""HTTP schema adapters for validation (re-export from ``src.models``)."""

from src.models.validation import (
    AggregatedValidationResult,
    CodelistValidationResult,
    GMLValidationResult,
    SchematronValidationResult,
    ValidationIssue,
    ValidationLayer,
    ValidationLevel,
    ValidationResult,
    ValidationSeverity,
    XSDValidationResult,
)

__all__ = [
    "AggregatedValidationResult",
    "CodelistValidationResult",
    "GMLValidationResult",
    "SchematronValidationResult",
    "ValidationIssue",
    "ValidationLayer",
    "ValidationLevel",
    "ValidationResult",
    "ValidationSeverity",
    "XSDValidationResult",
]
