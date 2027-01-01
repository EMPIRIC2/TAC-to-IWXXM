# scripts/frontend/audit-ci.sh — bats coverage (EV-080 )
# NFR-EV080-006: stub PATH helpers; no live network or cloud credentials.

load "${BATS_TEST_DIRNAME}/../helpers/load"

@test "scripts/frontend/audit-ci.sh: no finding, or no audit service, passes" {
  run bash scripts/frontend/audit-ci.sh
  [ "$status" -eq 0 ]
}

# A pnpm that answers what the test needs.
fake_pnpm() {
  mkdir -p "${BATS_TEST_TMPDIR}/bin"
  printf '#!/usr/bin/env bash\necho "%s"\nexit 1\n' "$1" > "${BATS_TEST_TMPDIR}/bin/pnpm"
  chmod +x "${BATS_TEST_TMPDIR}/bin/pnpm"
}

@test "scripts/frontend/audit-ci.sh: a finding fails" {
  fake_pnpm "1 vulnerabilities found"
  PATH="${BATS_TEST_TMPDIR}/bin:${PATH}" run bash scripts/frontend/audit-ci.sh
  [ "$status" -eq 1 ]
}

@test "scripts/frontend/audit-ci.sh: no audit service passes with a warning" {
  fake_pnpm "ERR_PNPM_AUDIT_BAD_RESPONSE"
  PATH="${BATS_TEST_TMPDIR}/bin:${PATH}" run bash scripts/frontend/audit-ci.sh
  [ "$status" -eq 0 ]
  [[ "$output" == *"nothing was checked"* ]]
}
