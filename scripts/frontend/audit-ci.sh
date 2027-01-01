#!/usr/bin/env bash
# Fail when a JavaScript package in the lockfile has a known security problem.
#
# Fix a finding with a version range in `pnpm.overrides` of the root package.json.
# When no fixed version exists, add the id with a reason and a date to
# `pnpm.auditConfig.ignoreGhsas` there.
set -euo pipefail
cd "$(dirname "$0")/../.."

if output="$(pnpm audit --audit-level=low 2>&1)"; then
  echo "${output}"
  exit 0
fi
echo "${output}"

# The registry sometimes has no audit service. That is not a finding.
if grep -Eqi 'ERR_PNPM_AUDIT_BAD_RESPONSE|endpoint.*retired' <<<"${output}"; then
  echo "WARN: the npm audit service is not available; nothing was checked"
  exit 0
fi
exit 1
