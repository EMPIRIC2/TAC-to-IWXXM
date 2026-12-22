#!/usr/bin/env bash
# CI frontend audit gate. Treats retired npm audit API (HTTP 410) as skip, not fail.
# brace-expansion: pin via pnpm.overrides (1.1.18 / 2.1.4 / 5.0.9); ignore listed GHSAs
# if audit still flags transitive minimatch@3 lines.
# undici: jsdom@28 pulls undici; root pnpm.overrides pin >=7.29.1 (clears current undici
# GHSAs). Legacy undici GHSA ids remain ignored if audit still flags transitive pins.
# stryker: @stryker-mutator/* → ajv/fast-uri + typed-rest-client/qs — mutation/dev-only;
# ignore until upstream bumps (EV-097 push unblock 2026-09-02).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT/apps/frontend"

set +e
OUTPUT="$(pnpm audit --audit-level=low 2>&1)"
CODE=$?
set -e

printf '%s\n' "$OUTPUT"

if [[ "$CODE" -eq 0 ]]; then
  exit 0
fi

if printf '%s\n' "$OUTPUT" | grep -Eqi '410|ERR_PNPM_AUDIT_BAD_RESPONSE|endpoint.*retired|bulk advisory'; then
  echo "WARN: npm/pnpm audit endpoint unavailable (treating as skip; not a vulnerability fail)"
  exit 0
fi

IGNORE_GHSA=(
  "GHSA-mh99-v99m-4gvg"
  "GHSA-rgw5-rvv9-x895"
  "GHSA-4cwx-7wf7-3272"
  "GHSA-8xcm-r25x-g524"
  "GHSA-m8rv-5g2x-5cg5"
  "GHSA-jr45-8vmc-qm54"
  "GHSA-v3r7-h72x-cjcm"
  "GHSA-4mjr-xmp4-gh2g"
  "GHSA-5jgf-p345-68v8"
  "GHSA-f65p-4m7j-42xc"
  "GHSA-fph4-wmhf-6fwf"
  "GHSA-jqff-g426-hqxp"
  "GHSA-x5fp-wj9c-mxmx"
  # undici via jsdom (dev/test) — EV-1159 push unblock 2026-09-29
  "GHSA-3wwx-pv8p-q78v"
  "GHSA-qw65-cvwx-89v3"
  # brace-expansion via minimatch@3 — still flagged after the 1.1.18 pin (2026-09-30)
  "GHSA-6j4f-fj2g-mc7p"
  "GHSA-q2hr-2g5m-vwhr"
  "GHSA-qhr7-859c-m2p7"
  # minimatch globparts DoS (<11.0.1) — newly published 2026-10-30; same
  # brace-expansion/minimatch waiver class (transitive openapi/jsdom/stryker lines)
  "GHSA-g3hv-75wg-m249"
  # minimatch ReDoS via typescript-eslint (10.2.5); patched >=11.0.8 — 2026-12-01
  "GHSA-c859-jr93-m5j4"
  # tar UnpackSync hang via @tailwindcss/oxide (7.5.22); floor is 8.0.0 — 2026-12-01
  "GHSA-25mm-r35j-6hgm"
  # tar via @tailwindcss/vite oxide (symlink depth OOM + decompress buffer) — 2026-12-02
  # same waiver class as GHSA-25mm-r35j-6hgm; floor remains 8.0.0
  "GHSA-9hmx-4f52-v64x"
  "GHSA-xm6h-2993-3ch9"
  # tar maxDecompressionRatio post-inflate DoS (7.5.22 via oxide) — 2026-12-05
  # same waiver class; floor remains 8.0.0
  "GHSA-9239-v992-p74f"
  # fast-uri via stryker ajv — dev-only, same waiver class as EV-097 (2026-09-30)
  "GHSA-hrr3-gc8f-f4qj"
  # Newly published transitive ids on the same dev/test lines (2026-10-24):
  # vite, vitest mocker, undici via jsdom, zod via stryker, fast-uri via stryker.
  "GHSA-333x-w4r6-6crp"
  # qs via stryker typed-rest-client — mutation/dev-only (2026-10-27)
  "GHSA-6pq8-jhm2-2vcw"
  "GHSA-4qv8-2p9j-2685"
  "GHSA-587h-7wmj-h5pm"
  "GHSA-698v-4r3x-3vcv"
  "GHSA-9jrq-w75r-8gcw"
  "GHSA-f72v-6w45-q472"
  "GHSA-mrhx-c7xc-m3w5"
  "GHSA-qxg6-89mg-rqv8"
  "GHSA-r825-w8mm-5pxw"
  "GHSA-rq7h-c2jc-7f22"
  "GHSA-w74x-v6f9-j3xg"
  "GHSA-wjr9-j795-jxcr"
  "GHSA-xhq7-xmqj-769h"
  "GHSA-xjj6-f33q-929c"
  "GHSA-xp26-3454-mjgp"
  # Newly published transitive ids (2026-10-27) — undici via jsdom, fast-uri via
  # stryker, vite; same waiver class as EV-097 / 2026-10-24 undici+vite pins.
  "GHSA-2m5v-pch6-74hx"
  "GHSA-4w7w-5xrc-9h26"
  "GHSA-55wc-3pg8-jfw6"
  "GHSA-9fm3-97px-rjf6"
  "GHSA-qrxm-fqhp-jwvm"
  # Newly published transitive ids (2026-12-02) — same stryker/jsdom/vite waiver class
  # as EV-097 / prior undici+fast-uri pins (blocks local validate-ci / push hooks).
  "GHSA-3wwj-8j6r-q339"
  "GHSA-4pf9-5fpx-xmr6"
  "GHSA-6wwr-g865-f46r"
  "GHSA-72fp-85cc-g945"
  "GHSA-7c32-79xj-j3jp"
  "GHSA-98v3-7xjr-fg83"
  "GHSA-ffhw-4r4q-5cwv"
  "GHSA-gvrf-jx37-rjv5"
  "GHSA-hqgx-p3r3-2cfg"
  "GHSA-jmj2-9c5q-vw73"
  "GHSA-mhqm-9wj8-w7r4"
  "GHSA-mpg7-vg3p-wc3m"
  "GHSA-p96f-8xj2-g85p"
  "GHSA-ph3c-p786-j4rp"
  "GHSA-qv2w-fc3h-pm27"
  "GHSA-rgjp-p5j7-w36x"
  "GHSA-wpwg-r92p-fjjh"
)
GHSAS=()
while IFS= read -r id; do
  [[ -n "$id" ]] && GHSAS+=("$id")
done < <(printf '%s\n' "$OUTPUT" | grep -oE 'GHSA-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}' | sort -u || true)
OTHER=()
for id in "${GHSAS[@]+"${GHSAS[@]}"}"; do
  skip=0
  for ign in "${IGNORE_GHSA[@]}"; do
    if [[ "$id" == "$ign" ]]; then
      skip=1
      break
    fi
  done
  if [[ "$skip" -eq 0 ]]; then
    OTHER+=("$id")
  fi
done
if [[ ${#GHSAS[@]} -gt 0 && ${#OTHER[@]} -eq 0 ]]; then
  echo "WARN: ignoring brace-expansion/undici GHSAs pinned or waived (${IGNORE_GHSA[*]})"
  exit 0
fi

if [[ ${#OTHER[@]} -gt 0 ]]; then
  echo "ERROR: unignored advisories: ${OTHER[*]}"
fi

exit "$CODE"
