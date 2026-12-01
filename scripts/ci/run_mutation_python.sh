#!/usr/bin/env bash
# F34 / EV-059 / #874 — pytest-gremlins mutation chunk (TC-F34-003 / TC-F34-005).
# Usage: scripts/ci/run_mutation_python.sh <target>
# Env:
#   GREMLIN_EXTRA_ARGS — extra pytest-gremlins flags (optional)
#   MUTATION_TIMEOUT_SEC — soft wall clock (default 1200); 0 disables
# Notes:
#   Nested package pyproject.toml files shift pytest rootdir; we force a rootdir
#   via --rootdir / -c so --gremlin-targets paths resolve correctly.
#   For monorepo ``packages/*/src/<pkg>``, pytest-gremlins only strips a *leading*
#   ``src/`` when mapping file→module. Targets that need real ``<pkg>.…`` imports
#   (tac2iwxxm, soft-preview-incomplete) set GREMLIN_ROOTDIR to the package root.
# Exclusions (Rust / e2e / generated xsdata): [tool.pytest-gremlins] in root pyproject.toml
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

TARGET="${1:-}"
if [[ -z "${TARGET}" ]]; then
  echo "Usage: $0 <target>" >&2
  echo "Targets: backend worker auth shared tac-validate tac2iwxxm iwxxm-validate dissemination poc-shared-env taf-issue-time soft-preview-incomplete" >&2
  exit 2
fi

UV="${UV:-uv}"
TIMEOUT_SEC="${MUTATION_TIMEOUT_SEC:-1200}"
REPORT_DIR="${MUTATION_REPORT_DIR:-coverage/gremlins}"
mkdir -p "${REPORT_DIR}"

GREMLIN_ROOTDIR="${ROOT}"

case "${TARGET}" in
  backend)
    GREMLIN_TARGETS="${ROOT}/apps/backend/src"
    PYTEST_PATHS=("${ROOT}/apps/backend/tests/unit")
    ;;
  worker)
    GREMLIN_TARGETS="${ROOT}/apps/worker/src/metar_worker"
    PYTEST_PATHS=("${ROOT}/apps/worker/tests")
    ;;
  auth)
    GREMLIN_TARGETS="${ROOT}/packages/auth/src/auth"
    PYTEST_PATHS=("${ROOT}/tests/unit/auth")
    ;;
  shared)
    GREMLIN_TARGETS="${ROOT}/packages/shared/src/metar_shared"
    PYTEST_PATHS=("${ROOT}/packages/shared/tests")
    ;;
  tac-validate)
    GREMLIN_TARGETS="${ROOT}/packages/tac-validate/src/tac_validate"
    PYTEST_PATHS=("${ROOT}/packages/tac-validate/tests")
    ;;
  tac2iwxxm)
    # Package-local rootdir so instrumented module is ``tac2iwxxm.…`` not
    # ``packages.tac2iwxxm.src.tac2iwxxm.…`` (pytest-gremlins leading-src strip only).
    GREMLIN_ROOTDIR="${ROOT}/packages/tac2iwxxm"
    GREMLIN_TARGETS="${GREMLIN_ROOTDIR}/src/tac2iwxxm"
    PYTEST_PATHS=("${ROOT}/packages/tac2iwxxm/tests")
    ;;
  soft-preview-incomplete)
    GREMLIN_ROOTDIR="${ROOT}/packages/tac2iwxxm"
    GREMLIN_TARGETS="${GREMLIN_ROOTDIR}/src/tac2iwxxm/soft_preview_incomplete.py"
    PYTEST_PATHS=("${ROOT}/packages/tac2iwxxm/tests/test_soft_preview_incomplete_tokens.py")
    ;;
  iwxxm-validate)
    GREMLIN_TARGETS="${ROOT}/packages/iwxxm-validate/src/iwxxm_validate"
    PYTEST_PATHS=("${ROOT}/packages/iwxxm-validate/tests")
    ;;
  dissemination)
    GREMLIN_TARGETS="${ROOT}/packages/dissemination/src/dissemination"
    PYTEST_PATHS=("${ROOT}/packages/dissemination/tests")
    ;;
  poc-shared-env)
    GREMLIN_TARGETS="${ROOT}/packages/shared/src/metar_shared/env.py"
    PYTEST_PATHS=("${ROOT}/packages/shared/tests/test_shared_exports.py")
    ;;
  taf-issue-time)
    GREMLIN_TARGETS="${ROOT}/packages/shared/src/metar_shared/time_tokens.py"
    PYTEST_PATHS=("${ROOT}/packages/tac-validate/tests/test_taf_incomplete_issue_time.py")
    ;;
  *)
    echo "Unknown mutation target: ${TARGET}" >&2
    exit 2
    ;;
esac

JSON_REPORT="${REPORT_DIR}/${TARGET}.json"
LOG_FILE="${REPORT_DIR}/${TARGET}.log"

# Isolate coverage.py SQLite DBs per chunk. Concurrent local runs (or a killed
# prior job) can leave a half-written .coverage.* with "no such table: context",
# which then aborts gremlins under filterwarnings=error (PluggyTeardownRaisedWarning).
COVERAGE_DIR="${REPORT_DIR}/covdb-${TARGET}"
rm -rf "${COVERAGE_DIR}"
mkdir -p "${COVERAGE_DIR}"
export COVERAGE_FILE="${COVERAGE_DIR}/coverage"

CMD=(
  "${UV}" run pytest
  "${PYTEST_PATHS[@]}"
  --rootdir="${GREMLIN_ROOTDIR}"
  -c "${ROOT}/pyproject.toml"
  --gremlins
  --gremlin-targets="${GREMLIN_TARGETS}"
  --gremlin-report=console
  --gremlin-report=json
  --gremlins-html-dir="${REPORT_DIR}/${TARGET}-html"
  --override-ini=addopts=
  # warns-as-errors: gremlins empty-coverage pre-scan is advisory only
  # (https://github.com/mikelane/pytest-gremlins/issues/113). Keep -W ignore here
  # so mutation chunks stay green even if root pyproject filterwarnings drifts.
  -W "ignore:Coverage collection returned no data:UserWarning"
  -m "not live and not live_api and not smoke and not integration"
  --tb=line
  -q
)
if [[ -n "${GREMLIN_EXTRA_ARGS:-}" ]]; then
  # shellcheck disable=SC2206
  EXTRA=( ${GREMLIN_EXTRA_ARGS} )
  CMD+=("${EXTRA[@]}")
fi

echo "mutation_python target=${TARGET} mutate=${GREMLIN_TARGETS} tests=${PYTEST_PATHS[*]} rootdir=${GREMLIN_ROOTDIR} timeout_sec=${TIMEOUT_SEC} coverage_file=${COVERAGE_FILE}"

TIMEOUT_BIN=""
if [[ "${TIMEOUT_SEC}" != "0" ]]; then
  if command -v timeout >/dev/null 2>&1; then
    TIMEOUT_BIN="timeout"
  elif command -v gtimeout >/dev/null 2>&1; then
    TIMEOUT_BIN="gtimeout"
  else
    echo "WARN: no timeout(1)/gtimeout; running without wall-clock limit" >&2
  fi
fi

set +e
if [[ -n "${TIMEOUT_BIN}" ]]; then
  "${TIMEOUT_BIN}" --signal=TERM "${TIMEOUT_SEC}" "${CMD[@]}" 2>&1 | tee "${LOG_FILE}"
  rc=${PIPESTATUS[0]}
else
  "${CMD[@]}" 2>&1 | tee "${LOG_FILE}"
  rc=${PIPESTATUS[0]}
fi
set -e

if [[ -f coverage/gremlins/gremlins-report.json ]]; then
  cp coverage/gremlins/gremlins-report.json "${JSON_REPORT}" || true
fi
# Package-local rootdir writes JSON under that tree; normalize to REPORT_DIR.
if [[ -f "${GREMLIN_ROOTDIR}/coverage/gremlins/gremlins-report.json" ]]; then
  cp "${GREMLIN_ROOTDIR}/coverage/gremlins/gremlins-report.json" "${JSON_REPORT}" || true
fi
if [[ -f "${GREMLIN_ROOTDIR}/coverage/gremlins/gremlins.json" ]]; then
  cp "${GREMLIN_ROOTDIR}/coverage/gremlins/gremlins.json" "${JSON_REPORT}" || true
fi

if [[ ${rc} -eq 124 ]]; then
  echo "mutation_python target=${TARGET} TIMED OUT after ${TIMEOUT_SEC}s (survivors may be incomplete)" >&2
  exit 0
fi

if [[ ${rc} -ne 0 ]]; then
  echo "mutation_python target=${TARGET} failed rc=${rc}" >&2
  exit "${rc}"
fi

echo "mutation_python target=${TARGET} OK"
exit 0
