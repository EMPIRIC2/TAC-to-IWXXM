"""Domain/OpenAPI models for public station-health routes."""

from __future__ import annotations

from pydantic import BaseModel, Field


class StationProductGradeModel(BaseModel):
    """
    One product grade inside a station window.

    Attributes
    ----------
    product : object
        Field ``product``.
    grade : object
        Field ``grade``.
    overall_score : object
        Field ``overall_score``.
    availability_score : object
        Field ``availability_score``.
    actual_count : object
        Field ``actual_count``.
    expected_count : object
        Field ``expected_count``.
    solidus_rate : object
        Field ``solidus_rate``.
    missing_digit_rate : object
        Field ``missing_digit_rate``.
    lint_severity_score : object
        Field ``lint_severity_score``.
    lint_error_count : object
        Field ``lint_error_count``.
    """

    product: str
    grade: str
    overall_score: float = 0.0
    availability_score: float = 0.0
    actual_count: int = 0
    expected_count: int = 0
    solidus_rate: float = 0.0
    missing_digit_rate: float = 0.0
    lint_severity_score: float = 100.0
    lint_error_count: int = 0


class StationCentennialMetricModel(BaseModel):
    """
    One Centennial recognition-criteria proxy or insufficient-data row.

    Attributes
    ----------
    id : object
        Field ``id``.
    label : object
        Field ``label``.
    status : object
        Field ``status``.
    score : object
        Field ``score``.
    detail : object
        Field ``detail``.
    """

    id: str
    label: str
    status: str = Field(description="available or insufficient_data")
    score: float | None = None
    detail: str = ""


class StationTier1DimensionModel(BaseModel):
    """
    One Tier 1 WMO/ICAO-traceable station-health dimension.

    Attributes
    ----------
    id : str
        Metric id (for example ``metar_availability``).
    label : str
        Operator label.
    score_pct : float | None
        Percent score when computable.
    band : str
        Traffic-light band (A/B/C/F/black/pink/grey/n/a).
    numerator : int
        Numerator count.
    denominator : int
        Denominator count.
    source : str
        Published WMO/ICAO citation.
    notes : str
        Operator notes (T2I-observed, missing schedule, heuristics).
    schematron_commit : str | None
        Pinned Schematron commit when applicable.
    """

    id: str
    label: str
    score_pct: float | None = None
    band: str = "n/a"
    numerator: int = 0
    denominator: int = 0
    source: str = ""
    notes: str = ""
    schematron_commit: str | None = None


class StationListItemModel(BaseModel):
    """
    One station row on the dashboard list.

    Attributes
    ----------
    icao : object
        Field ``icao``.
    name : object
        Field ``name``.
    wmo_region : object
        Field ``wmo_region``.
    overall_grade : object
        Field ``overall_grade``.
    overall_score : object
        Field ``overall_score``.
    products : object
        Field ``products``.
    """

    icao: str
    name: str | None = None
    wmo_region: str = Field(
        default="unknown",
        description="WMO Regional Association id (I-VI) or unknown",
    )
    overall_grade: str
    overall_score: float = 0.0
    products: list[StationProductGradeModel] = Field(default_factory=list)
    maintenance_tag_counts: dict[str, int] = Field(default_factory=dict)
    file_format_counts: dict[str, int] = Field(default_factory=dict)
    issue_code_counts: dict[str, int] = Field(default_factory=dict)
    centennial_metrics: list[StationCentennialMetricModel] = Field(default_factory=list)
    tier1_dimensions: list[StationTier1DimensionModel] = Field(default_factory=list)
    tier2_counts: dict[str, object] = Field(default_factory=dict)
    grading_profile: str = Field(default="car-cmo-v1", description="Threshold profile id")


class StationHealthSummaryModel(BaseModel):
    """
    Rollup counts for the list response.

    Attributes
    ----------
    station_count : object
        Field ``station_count``.
    grade_counts : object
        Field ``grade_counts``.
    """

    station_count: int = 0
    grade_counts: dict[str, int] = Field(default_factory=dict)


class StationHealthListResponse(BaseModel):
    """
    Response for GET /api/v1/station-health.

    Attributes
    ----------
    window : object
        Field ``window``.
    computed_at : object
        Field ``computed_at``.
    stations : object
        Field ``stations``.
    summary : object
        Field ``summary``.
    """

    window: str
    computed_at: str
    stations: list[StationListItemModel] = Field(default_factory=list)
    summary: StationHealthSummaryModel = Field(default_factory=StationHealthSummaryModel)


class StationWindowModel(BaseModel):
    """
    One window block on the station detail page.

    Attributes
    ----------
    overall_grade : object
        Field ``overall_grade``.
    overall_score : object
        Field ``overall_score``.
    products : object
        Field ``products``.
    """

    overall_grade: str
    overall_score: float = 0.0
    products: list[StationProductGradeModel] = Field(default_factory=list)
    maintenance_tag_counts: dict[str, int] = Field(default_factory=dict)
    file_format_counts: dict[str, int] = Field(default_factory=dict)
    issue_code_counts: dict[str, int] = Field(default_factory=dict)
    centennial_metrics: list[StationCentennialMetricModel] = Field(default_factory=list)
    tier1_dimensions: list[StationTier1DimensionModel] = Field(default_factory=list)
    tier2_counts: dict[str, object] = Field(default_factory=dict)
    grading_profile: str = "car-cmo-v1"


class StationHealthDetailResponse(BaseModel):
    """
    Response for GET /api/v1/station-health/{icao}.

    Attributes
    ----------
    icao : object
        Field ``icao``.
    name : object
        Field ``name``.
    wmo_region : object
        Field ``wmo_region``.
    windows : object
        Field ``windows``.
    record_count : object
        Field ``record_count``.
    """

    icao: str
    name: str | None = None
    wmo_region: str = Field(
        default="unknown",
        description="WMO Regional Association id (I-VI) or unknown",
    )
    windows: dict[str, StationWindowModel] = Field(default_factory=dict)
    record_count: int = 0
    maintenance_tag_counts: dict[str, int] = Field(default_factory=dict)
    file_format_counts: dict[str, int] = Field(default_factory=dict)
    issue_code_counts: dict[str, int] = Field(default_factory=dict)
    centennial_metrics: list[StationCentennialMetricModel] = Field(default_factory=list)


class StationHealthStationSearchItemModel(BaseModel):
    """
    One typeahead candidate for GET /api/v1/station-health/stations.

    Attributes
    ----------
    icao : str
        Station ICAO.
    name : str | None
        Optional station name.
    wmo_region : str
        WMO Regional Association id (I-VI) or unknown.
    overall_grade : str | None
        6h overall grade, or ``None`` when the station has no graded records.
    """

    icao: str
    name: str | None = None
    wmo_region: str = Field(default="unknown", description="WMO Regional Association id (I-VI) or unknown")
    overall_grade: str | None = Field(default=None, description="6h grade or null without graded records")


class StationHealthStationSearchResponse(BaseModel):
    """
    Response for GET /api/v1/station-health/stations.

    Attributes
    ----------
    stations : list[StationHealthStationSearchItemModel]
        Ordered: exact ICAO, ICAO prefix A-Z, then name matches A-Z.
    """

    stations: list[StationHealthStationSearchItemModel] = Field(default_factory=list)


class StationHealthSeriesPointModel(BaseModel):
    """
    One bucket on a per-station Tier 1 metric series.

    Attributes
    ----------
    t : str
        ISO-8601 bucket start (UTC ``Z``).
    score_pct : float | None
        Percent score, or ``None`` when nothing was expected or received.
    band : str
        Band token (A/B/C/F/black/pink/grey/n/a).
    numerator : int
        Numerator count for the bucket.
    denominator : int
        Denominator count for the bucket.
    """

    t: str
    score_pct: float | None = None
    band: str = "n/a"
    numerator: int = 0
    denominator: int = 0


class StationHealthSeriesResponse(BaseModel):
    """
    Response for GET /api/v1/station-health/{icao}/series.

    Attributes
    ----------
    icao : str
        Station ICAO.
    metric : str
        Tier 1 metric id.
    window : str
        Window id (6h / 1d / 30d / 90d).
    bucket : str
        Bucket id (1h / 1d).
    computed_at : str
        Computation timestamp (ISO-8601 Z).
    points : list[StationHealthSeriesPointModel]
        Fixed-length bucket list, oldest first.
    """

    icao: str
    metric: str
    window: str
    bucket: str
    computed_at: str
    points: list[StationHealthSeriesPointModel] = Field(default_factory=list)


class StationMetricDefinitionModel(BaseModel):
    """
    One extensible dashboard metric card.

    Attributes
    ----------
    id : object
        Field ``id``.
    label : object
        Field ``label``.
    description : object
        Field ``description``.
    unit : object
        Field ``unit``.
    higher_is_better : object
        Field ``higher_is_better``.
    """

    id: str
    label: str
    description: str
    unit: str | None = None
    higher_is_better: bool = True


class StationHealthMetricsResponse(BaseModel):
    """
    Response for GET /api/v1/station-health/metrics.

    Attributes
    ----------
    metrics : object
        Field ``metrics``.
    """

    metrics: list[StationMetricDefinitionModel] = Field(default_factory=list)


class StationEvalLintCodeModel(BaseModel):
    """
    One top lint code from the FR-045 live-eval snapshot.

    Attributes
    ----------
    code : str
        Lint or issue code.
    count : int
        Occurrences in the snapshot window.
    """

    code: str
    count: int = 0


class StationEvalFailureModel(BaseModel):
    """
    One failure location from the FR-045 live-eval snapshot.

    Attributes
    ----------
    place_key : str
        Station ICAO or place id.
    product : str
        Map product id.
    stage : str
        Failure stage (lint, convert, …).
    code : str
        Issue or failure code.
    """

    place_key: str
    product: str
    stage: str
    code: str


class StationEvalProductBreakdownModel(BaseModel):
    """
    Failure counts for one product in the eval-benchmark panel.

    Attributes
    ----------
    product : str
        Product id.
    failure_count : int
        Number of failure_locations rows for that product.
    """

    product: str
    failure_count: int = 0


class StationEvalIwxxmModel(BaseModel):
    """
    IWXXM validation rollup from the FR-045 snapshot.

    Attributes
    ----------
    pass_ : int
        Reports with IWXXM present (serialized as ``pass``).
    fail : int
        Convert or validation failures.
    skip : int
        Partial-decode / skipped counts.
    """

    pass_: int = Field(default=0, alias="pass")
    fail: int = 0
    skip: int = 0

    model_config = {"populate_by_name": True}


class StationHealthEvalBenchmarkResponse(BaseModel):
    """
    Response for GET /api/v1/station-health/eval-benchmark (FR-047 / FR-072).

    Surfaces the latest live-map evaluation snapshot for Station health, with
    optional ICAO-filtered failure locations and a product failure breakdown.

    Attributes
    ----------
    computed_at : str
        Snapshot timestamp (ISO-8601 Z).
    window_hours : int
        Eval window length in hours.
    products : list[str]
        Products present in the snapshot.
    partial_decode_count : int
        Partial-decode count.
    lint_count : int
        Lint issue count.
    top_lint_codes : list[StationEvalLintCodeModel]
        Top lint codes.
    convert_failure_count : int
        Convert failure count.
    iwxxm_validation : StationEvalIwxxmModel
        IWXXM pass/fail/skip rollup.
    failure_locations : list[StationEvalFailureModel]
        Failure rows (optionally ICAO-filtered).
    product_breakdown : list[StationEvalProductBreakdownModel]
        Failure counts by product.
    icao_filter : str | None
        Applied ICAO filter, if any.
    """

    computed_at: str
    window_hours: int = 24
    products: list[str] = Field(default_factory=list)
    partial_decode_count: int = 0
    lint_count: int = 0
    top_lint_codes: list[StationEvalLintCodeModel] = Field(default_factory=list)
    convert_failure_count: int = 0
    iwxxm_validation: StationEvalIwxxmModel = Field(default_factory=StationEvalIwxxmModel)
    failure_locations: list[StationEvalFailureModel] = Field(default_factory=list)
    product_breakdown: list[StationEvalProductBreakdownModel] = Field(default_factory=list)
    icao_filter: str | None = None
