"""Detector packs: rules written in YAML that search a report and raise issues."""

from tac_validate.detectors.catalog_load import detector_mode, load_detector_catalog
from tac_validate.detectors.models import (
    DEFAULT_LINT_BUDGET,
    ENV_DETECTOR_DIR,
    ENV_DETECTOR_MODE,
    DetectorError,
    DetectorKind,
    DetectorPack,
    DetectorRule,
    DetectorStage,
    EmitSpec,
    PreprocessSpec,
    PythonDetector,
    ShadowCompareResult,
)
from tac_validate.detectors.parse_rules import load_detector_pack
from tac_validate.detectors.run import (
    compare_shadow,
    example_python_hatch,
    example_python_hatch_emit,
    issue_keys,
    run_detector_pack,
    run_r2_visibility_detectors,
    run_theme_pack,
)

__all__ = [
    "DEFAULT_LINT_BUDGET",
    "ENV_DETECTOR_DIR",
    "ENV_DETECTOR_MODE",
    "DetectorError",
    "DetectorKind",
    "DetectorPack",
    "DetectorRule",
    "DetectorStage",
    "EmitSpec",
    "PreprocessSpec",
    "PythonDetector",
    "ShadowCompareResult",
    "compare_shadow",
    "detector_mode",
    "example_python_hatch",
    "example_python_hatch_emit",
    "issue_keys",
    "load_detector_catalog",
    "load_detector_pack",
    "run_detector_pack",
    "run_r2_visibility_detectors",
    "run_theme_pack",
]
