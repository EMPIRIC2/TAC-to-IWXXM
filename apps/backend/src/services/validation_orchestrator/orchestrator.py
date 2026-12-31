"""Run the validation layers on one report and collect their issues."""

import logging
from concurrent.futures import Future, ThreadPoolExecutor
from typing import Any

from ...schemas.validation import (
    CodelistValidationResult,
    GMLValidationResult,
    SchematronValidationResult,
    ValidationIssue,
    ValidationLayer,
    ValidationResult,
    ValidationSeverity,
    XSDValidationResult,
)
from .. import iwxxm_validation_adapter as iwxxm_adapter
from ..validation import ValidationService
from .result import ComprehensiveValidationResult, ValidationOutcome

logger = logging.getLogger(__name__)


class ValidationOrchestrator:
    """Runs the seven validation layers on one report.

    1. AIRPORT_ICAO, 2. TAC_SYNTAX, 3. XML_WELLFORMED, and 4. XML_SCHEMA run in this
    order, and each one can stop the run. 5. SCHEMATRON, 6. GML_REFERENCES, and
    7. WMO_CODELISTS then run side by side. Layers 3 to 7 use the ``iwxxm-validate`` package.

    Attributes
    ----------
    validation_service : ValidationService
        Checks of the TAC text (layers 1 and 2).
    """

    def __init__(self) -> None:
        """Make the service that checks the TAC text."""
        self.validation_service = ValidationService()

    def _is_validation_passed(self, result: ValidationOutcome) -> bool:
        """Read the result of one layer, whichever of the two result fields it has.

        Parameters
        ----------
        result : ValidationOutcome
            Result of a layer.

        Returns
        -------
        bool
            The value of ``passed`` or ``is_valid``. False when the result has neither.
        """
        passed = getattr(result, "passed", None)
        if isinstance(passed, bool):
            return passed
        is_valid = getattr(result, "is_valid", None)
        if isinstance(is_valid, bool):
            return is_valid
        logger.warning(f"Unknown result type {type(result)}: cannot determine pass/fail")
        return False

    def validate_wellformed(self, xml_content: str) -> ValidationResult:
        """Check that the document is well-formed XML (layer 3).

        Parameters
        ----------
        xml_content : str
            IWXXM document.

        Returns
        -------
        ValidationResult
            Issues of this layer.
        """
        return iwxxm_adapter.validate_wellformed(xml_content)

    def validate_xml_schema(self, xml_content: str, version: str) -> XSDValidationResult:
        """Check the document against the XML schema (layer 4).

        Parameters
        ----------
        xml_content : str
            IWXXM document.
        version : str
            IWXXM version, such as ``2025-2``.

        Returns
        -------
        XSDValidationResult
            Issues of this layer.
        """
        return iwxxm_adapter.validate_xml_schema(xml_content, version)

    def _validate_schematron(self, xml_content: str, version: str) -> SchematronValidationResult:
        """Check the document against the Schematron rules (layer 5).

        Parameters
        ----------
        xml_content : str
            IWXXM document.
        version : str
            IWXXM version, such as ``2025-2``.

        Returns
        -------
        SchematronValidationResult
            Issues of this layer.
        """
        return iwxxm_adapter.validate_schematron(xml_content, version)

    def validate(
        self,
        xml_content: str,
        *,
        iwxxm_version: str,
        layers: list[ValidationLayer] | None = None,
    ) -> ComprehensiveValidationResult:
        """Check a document without its TAC text. No layer stops the run.

        Parameters
        ----------
        xml_content : str
            IWXXM document.
        iwxxm_version : str
            IWXXM version, such as ``2025-2``.
        layers : list[ValidationLayer] | None
            Layers to run, or None for all.

        Returns
        -------
        ComprehensiveValidationResult
            Outcome of the layers.
        """
        return self.validate_complete(
            tac_text="",
            xml_content=xml_content,
            version=iwxxm_version,
            layers=layers,
            stop_on_error=False,
        )

    def validate_complete(
        self,
        tac_text: str,
        xml_content: str,
        version: str,
        layers: list[ValidationLayer] | None = None,
        stop_on_error: bool = True,
    ) -> ComprehensiveValidationResult:
        """Check a report with every selected layer.

        Parameters
        ----------
        tac_text : str
            Report as text. When it is empty, layers 1 and 2 are left out.
        xml_content : str
            IWXXM document.
        version : str
            IWXXM version, such as ``2025-2``.
        layers : list[ValidationLayer] | None
            Layers to run, or None for all.
        stop_on_error : bool
            Stop at the first of layers 1 to 4 that fails.

        Returns
        -------
        ComprehensiveValidationResult
            Outcome of the layers.

        Examples
        --------
        >>> result = ValidationOrchestrator().validate_complete(
        ...     tac_text="", xml_content="<open>", version="2025-2", layers=[ValidationLayer.XML_WELLFORMED]
        ... )
        >>> result.is_valid, result.layers_failed == [ValidationLayer.XML_WELLFORMED]
        (False, True)
        """
        if layers is None:
            layers = list(ValidationLayer)

        layers_run: list[ValidationLayer] = []
        layers_passed: list[ValidationLayer] = []
        layers_failed: list[ValidationLayer] = []
        all_issues: list[ValidationIssue] = []
        issues_by_layer: dict[ValidationLayer, list[ValidationIssue]] = {}
        stopped_at_layer = None

        # XML-only validate has no TAC. Skip TAC layers so AIRPORT_ICAO / TAC_SYNTAX
        # do not false-fail on empty manual_text (CMO T002; F2 / F13).
        tac_present = bool((tac_text or "").strip())
        if not tac_present:
            layers = [
                layer
                for layer in layers
                if layer
                not in (
                    ValidationLayer.AIRPORT_ICAO,
                    ValidationLayer.TAC_SYNTAX,
                )
            ]

        if ValidationLayer.AIRPORT_ICAO in layers:
            logger.info("Running Layer 1: AIRPORT_ICAO validation")
            layers_run.append(ValidationLayer.AIRPORT_ICAO)

            try:
                result = self.validation_service.validate_airport_icao(tac_text)

                if result.issues:
                    all_issues.extend(result.issues)
                    issues_by_layer[ValidationLayer.AIRPORT_ICAO] = result.issues

                if self._is_validation_passed(result):
                    layers_passed.append(ValidationLayer.AIRPORT_ICAO)
                else:
                    layers_failed.append(ValidationLayer.AIRPORT_ICAO)

                    if stop_on_error:
                        logger.warning("Layer 1 failed, stopping validation")
                        stopped_at_layer = ValidationLayer.AIRPORT_ICAO
                        return ComprehensiveValidationResult(
                            is_valid=False,
                            layers_run=layers_run,
                            layers_passed=layers_passed,
                            layers_failed=layers_failed,
                            all_issues=all_issues,
                            issues_by_layer=issues_by_layer,
                            version=version,
                            stopped_at_layer=stopped_at_layer,
                        )
            except Exception as e:
                logger.error(f"Layer 1 validation error: {e}")
                layers_failed.append(ValidationLayer.AIRPORT_ICAO)

        if ValidationLayer.TAC_SYNTAX in layers:
            logger.info("Running Layer 2: TAC_SYNTAX validation")
            layers_run.append(ValidationLayer.TAC_SYNTAX)

            try:
                result = self.validation_service.validate_tac_syntax(tac_text)

                if result.issues:
                    all_issues.extend(result.issues)
                    issues_by_layer[ValidationLayer.TAC_SYNTAX] = result.issues

                if self._is_validation_passed(result):
                    layers_passed.append(ValidationLayer.TAC_SYNTAX)
                else:
                    layers_failed.append(ValidationLayer.TAC_SYNTAX)

                    if stop_on_error:
                        logger.warning("Layer 2 failed, stopping validation")
                        stopped_at_layer = ValidationLayer.TAC_SYNTAX
                        return ComprehensiveValidationResult(
                            is_valid=False,
                            layers_run=layers_run,
                            layers_passed=layers_passed,
                            layers_failed=layers_failed,
                            all_issues=all_issues,
                            issues_by_layer=issues_by_layer,
                            version=version,
                            stopped_at_layer=stopped_at_layer,
                        )
            except Exception as e:
                logger.error(f"Layer 2 validation error: {e}")
                layers_failed.append(ValidationLayer.TAC_SYNTAX)

        if ValidationLayer.XML_WELLFORMED in layers:
            logger.info("Running Layer 3: XML_WELLFORMED validation")
            layers_run.append(ValidationLayer.XML_WELLFORMED)

            try:
                result = self.validate_wellformed(xml_content)

                if result.issues:
                    all_issues.extend(result.issues)
                    issues_by_layer[ValidationLayer.XML_WELLFORMED] = result.issues

                if self._is_validation_passed(result):
                    layers_passed.append(ValidationLayer.XML_WELLFORMED)
                else:
                    layers_failed.append(ValidationLayer.XML_WELLFORMED)

                    if stop_on_error:
                        logger.warning("Layer 3 failed, stopping validation")
                        stopped_at_layer = ValidationLayer.XML_WELLFORMED
                        return ComprehensiveValidationResult(
                            is_valid=False,
                            layers_run=layers_run,
                            layers_passed=layers_passed,
                            layers_failed=layers_failed,
                            all_issues=all_issues,
                            issues_by_layer=issues_by_layer,
                            version=version,
                            stopped_at_layer=stopped_at_layer,
                        )
            except Exception as e:
                logger.error(f"Layer 3 validation error: {e}")
                layers_failed.append(ValidationLayer.XML_WELLFORMED)

        if ValidationLayer.XML_SCHEMA in layers:
            logger.info("Running Layer 4: XML_SCHEMA validation")
            layers_run.append(ValidationLayer.XML_SCHEMA)

            try:
                result = self.validate_xml_schema(xml_content, version)

                if result.issues:
                    all_issues.extend(result.issues)
                    issues_by_layer[ValidationLayer.XML_SCHEMA] = result.issues

                if self._is_validation_passed(result):
                    layers_passed.append(ValidationLayer.XML_SCHEMA)
                else:
                    layers_failed.append(ValidationLayer.XML_SCHEMA)

                    if stop_on_error:
                        logger.warning("Layer 4 failed, stopping validation")
                        stopped_at_layer = ValidationLayer.XML_SCHEMA
                        return ComprehensiveValidationResult(
                            is_valid=False,
                            layers_run=layers_run,
                            layers_passed=layers_passed,
                            layers_failed=layers_failed,
                            all_issues=all_issues,
                            issues_by_layer=issues_by_layer,
                            version=version,
                            stopped_at_layer=stopped_at_layer,
                        )
            except Exception as e:
                logger.error(f"Layer 4 validation error: {e}")
                layers_failed.append(ValidationLayer.XML_SCHEMA)

        parallel_layers = [
            layer
            for layer in [ValidationLayer.SCHEMATRON, ValidationLayer.GML_REFERENCES, ValidationLayer.WMO_CODELISTS]
            if layer in layers
        ]

        if parallel_layers:
            logger.info(f"Running layers {parallel_layers} in parallel")

            with ThreadPoolExecutor(max_workers=3) as executor:
                futures: dict[ValidationLayer, Future[Any]] = {}

                if ValidationLayer.SCHEMATRON in parallel_layers:
                    futures[ValidationLayer.SCHEMATRON] = executor.submit(
                        self._validate_schematron, xml_content, version
                    )

                if ValidationLayer.GML_REFERENCES in parallel_layers:
                    futures[ValidationLayer.GML_REFERENCES] = executor.submit(self._run_gml_layer, xml_content, version)

                if ValidationLayer.WMO_CODELISTS in parallel_layers:
                    futures[ValidationLayer.WMO_CODELISTS] = executor.submit(
                        self._run_codelist_layer, xml_content, version
                    )

                for layer, future in futures.items():
                    layers_run.append(layer)

                    try:
                        result = future.result(timeout=30)

                        if result.issues:
                            all_issues.extend(result.issues)
                            issues_by_layer[layer] = result.issues

                        if self._is_validation_passed(result):
                            layers_passed.append(layer)
                        else:
                            layers_failed.append(layer)

                    except Exception as e:
                        logger.error(f"Layer {layer} validation error: {e}")
                        layers_failed.append(layer)

                        issue = ValidationIssue(
                            layer=layer,
                            level=ValidationSeverity.ERROR,
                            message=f"Validation error: {e!s}",
                            code="VALIDATION_ERROR",
                        )
                        all_issues.append(issue)
                        issues_by_layer[layer] = [issue]

        is_valid = len(layers_failed) == 0

        logger.info(
            f"Validation complete: {len(layers_passed)} passed, "
            f"{len(layers_failed)} failed, {len(all_issues)} total issues"
        )

        return ComprehensiveValidationResult(
            is_valid=is_valid,
            layers_run=layers_run,
            layers_passed=layers_passed,
            layers_failed=layers_failed,
            all_issues=all_issues,
            issues_by_layer=issues_by_layer,
            version=version,
            stopped_at_layer=stopped_at_layer,
        )

    @staticmethod
    def _run_gml_layer(xml_content: str, version: str) -> GMLValidationResult:
        """Check the links between GML elements (layer 6).

        Parameters
        ----------
        xml_content : str
            IWXXM document.
        version : str
            IWXXM version, such as ``2025-2``.

        Returns
        -------
        GMLValidationResult
            Issues of this layer.
        """
        is_valid, issues = iwxxm_adapter.validate_gml_references(xml_content, version)
        return GMLValidationResult(is_valid=is_valid, issues=issues)

    @staticmethod
    def _run_codelist_layer(xml_content: str, version: str) -> CodelistValidationResult:
        """Check the WMO code list links (layer 7).

        Parameters
        ----------
        xml_content : str
            IWXXM document.
        version : str
            IWXXM version, such as ``2025-2``.

        Returns
        -------
        CodelistValidationResult
            Issues of this layer.
        """
        is_valid, issues = iwxxm_adapter.validate_wmo_codelists(xml_content, version)
        return CodelistValidationResult(is_valid=is_valid, issues=issues)


_orchestrator_instance: ValidationOrchestrator | None = None


def get_validation_orchestrator() -> ValidationOrchestrator:
    """Give the one orchestrator of this process. The first call makes it.

    Returns
    -------
    ValidationOrchestrator
        The same object on every call.

    Examples
    --------
    >>> get_validation_orchestrator() is get_validation_orchestrator()
    True
    """
    global _orchestrator_instance
    if _orchestrator_instance is None:
        _orchestrator_instance = ValidationOrchestrator()
    return _orchestrator_instance
