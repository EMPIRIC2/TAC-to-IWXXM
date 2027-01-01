#!/usr/bin/env bash
# Pin DOKS Deployments to an immutable GHCR TIMESTAMP-SHA tag and wait for rollout.
#
# Usage:
#   bash scripts/deploy/doks_rollout_images.sh <image_tag>
#   IMAGE_TAG=20260805003332-5245f8d bash scripts/deploy/doks_rollout_images.sh
#
# Env:
#   DOKS_NAMESPACE   default: metar-iwxxm
#   GHCR_OWNER_REPO  default: empiric2/tac-to-iwxxm
#   ROLLOUT_TIMEOUT  default: 180s
#
# Traces: F30 AC7 / TC-F30-007 / S042 / EV-034 / E34-1..2
# HF-live-map-still-broken: fill live-map cache on staging AND prod.
# github-actions-deploy Role has patch/update on Deployments, not create —
# never kubectl-apply a missing Deployment (prod 2026-12-04 Forbidden).
set -euo pipefail

TAG="${1:-${IMAGE_TAG:-}}"
if [[ -z "${TAG}" ]]; then
  echo "usage: $0 <image_tag>" >&2
  exit 2
fi

NS="${DOKS_NAMESPACE:-metar-iwxxm}"
OWNER="${GHCR_OWNER_REPO:-empiric2/tac-to-iwxxm}"
TIMEOUT="${ROLLOUT_TIMEOUT:-180s}"
REGISTRY="${GHCR_REGISTRY:-ghcr.io}"

API_IMG="${REGISTRY}/${OWNER}/backend:${TAG}"
FE_IMG="${REGISTRY}/${OWNER}/frontend:${TAG}"
WORKER_IMG="${REGISTRY}/${OWNER}/worker:${TAG}"

echo "DOKS rollout ns=${NS} tag=${TAG}"
echo "  metar-api      -> ${API_IMG}"
echo "  metar-frontend -> ${FE_IMG}"
echo "  metar-worker   -> ${WORKER_IMG}"
echo "  metar-map-translator -> ${API_IMG} (scale/update if present)"

# Keep alembic initContainer on the same backend tag as api (EV-933: otherwise
# new revisions never apply because init stayed on a stale pin like ev031-doks).
kubectl -n "${NS}" set image "deploy/metar-api" \
  "api=${API_IMG}" "alembic-upgrade=${API_IMG}"
# The frontend image listens on 8080 as uid 101. CD does not apply the manifests,
# so send the port and the image in one patch: the image alone would leave the
# Service and the probes on port 80. "$patch: replace" drops the old port entry.
kubectl -n "${NS}" patch "deploy/metar-frontend" --type strategic --patch "$(cat <<EOF
spec:
  template:
    spec:
      containers:
        - name: frontend
          image: ${FE_IMG}
          ports:
            - \$patch: replace
            - name: http
              containerPort: 8080
          securityContext:
            runAsNonRoot: true
            allowPrivilegeEscalation: false
            capabilities:
              drop: ["ALL"]
EOF
)"
kubectl -n "${NS}" set image "deploy/metar-worker" "worker=${WORKER_IMG}"

# Live-map cache fill. Prefer translator when the Deployment already exists
# (staging). If missing (prod never bootstrapped), turn on API refresh instead
# of kubectl apply/create (SA Forbidden on create).
if kubectl -n "${NS}" get "deploy/metar-map-translator" >/dev/null 2>&1; then
  kubectl -n "${NS}" patch "deploy/metar-map-translator" --type strategic --patch '{"spec":{"replicas":1}}'

  kubectl -n "${NS}" set image "deploy/metar-map-translator" "translator=${API_IMG}"
  kubectl -n "${NS}" set env "deploy/metar-api" "LIVE_MAP_REFRESH=0"
  kubectl -n "${NS}" rollout status "deploy/metar-map-translator" --timeout="${TIMEOUT}"
else
  echo "metar-map-translator missing in ${NS}; enabling API LIVE_MAP_REFRESH=1 (no Deployment create)"
  kubectl -n "${NS}" set env "deploy/metar-api" "LIVE_MAP_REFRESH=1"
fi

# Image updates do not add env from the API manifest. Without this, the API
# can keep an empty in-memory cache while Postgres holds (or should hold) rows.
kubectl -n "${NS}" patch "deploy/metar-api" --type strategic --patch "$(cat <<'EOF'
spec:
  template:
    spec:
      containers:
        - name: api
          env:
            - name: LIVE_MAP_CACHE_URL
              valueFrom:
                secretKeyRef:
                  name: metar-api-secrets
                  key: DATABASE_URL
EOF
)"

kubectl -n "${NS}" rollout status "deploy/metar-api" --timeout="${TIMEOUT}"
kubectl -n "${NS}" rollout status "deploy/metar-frontend" --timeout="${TIMEOUT}"
kubectl -n "${NS}" rollout status "deploy/metar-worker" --timeout="${TIMEOUT}"

echo "DOKS rollout complete:"
kubectl -n "${NS}" get deploy metar-api metar-frontend metar-worker \
  -o jsonpath='{range .items[*]}{.metadata.name}{"\t"}{range .spec.template.spec.containers[*]}{.name}={.image}{" "}{end}{"\n"}{end}'
if kubectl -n "${NS}" get "deploy/metar-map-translator" >/dev/null 2>&1; then
  kubectl -n "${NS}" get deploy metar-map-translator \
    -o jsonpath='{.metadata.name}{"\t"}{range .spec.template.spec.containers[*]}{.name}={.image}{" "}{end}{"\n"}'
fi
