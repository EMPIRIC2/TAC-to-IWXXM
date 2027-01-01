/**
 * Station health public API client.
 */

/**
 * Per-product grade row for one station window.
 * @example
 * const _ = true;
 */
export interface StationProductGrade {
  product: string;
  grade: string;
  overall_score: number;
  availability_score: number;
  actual_count: number;
  expected_count: number;
  solidus_rate: number;
  missing_digit_rate: number;
  lint_severity_score: number;
  lint_error_count: number;
}

/**
 * Centennial recognition-criteria proxy row.
 * @example
 * const _ = true;
 */
export interface StationCentennialMetric {
  id: string;
  label: string;
  status: string;
  score?: number | null;
  detail: string;
}

/**
 * Tier 1 WMO/ICAO-traceable dimension for one station window.
 * @example
 * const _ = true;
 */
export interface StationTier1Dimension {
  id: string;
  label: string;
  score_pct?: number | null;
  band: string;
  numerator: number;
  denominator: number;
  source: string;
  notes?: string;
  schematron_commit?: string | null;
}

/**
 * One station row in the health list payload.
 * @example
 * const _ = true;
 */
export interface StationHealthListItem {
  icao: string;
  name?: string | null;
  wmo_region?: string | null;
  overall_grade: string;
  overall_score: number;
  products: StationProductGrade[];
  maintenance_tag_counts?: Record<string, number>;
  file_format_counts?: Record<string, number>;
  issue_code_counts?: Record<string, number>;
  centennial_metrics?: StationCentennialMetric[];
  tier1_dimensions?: StationTier1Dimension[];
  tier2_counts?: Record<string, unknown>;
  grading_profile?: string;
}

/**
 * List response for `/api/v1/station-health`.
 * @example
 * const _ = true;
 */
export interface StationHealthListResponse {
  window: string;
  computed_at: string;
  stations: StationHealthListItem[];
  summary: {
    station_count: number;
    grade_counts: Record<string, number>;
  };
}
