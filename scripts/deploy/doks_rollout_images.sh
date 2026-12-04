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
# HF-live-map-still-broken: map translator owns feed loop on staging AND prod.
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
echo "  metar-map-translator -> ${API_IMG}"

# Keep alembic initContainer on the same backend tag as api (EV-933: otherwise
# new revisions never apply because init stayed on a stale pin like ev031-doks).
kubectl -n "${NS}" set image "deploy/metar-api" \
  "api=${API_IMG}" "alembic-upgrade=${API_IMG}"
kubectl -n "${NS}" set image "deploy/metar-frontend" "frontend=${FE_IMG}"
kubectl -n "${NS}" set image "deploy/metar-worker" "worker=${WORKER_IMG}"

# Map translator owns the AWC → cache loop. API sets LIVE_MAP_REFRESH=0 so it
# does not double-fetch. Apply on staging and prod (HF-live-map-still-broken:
# prod was left at replicas 0 → empty GET /api/v1/live-map).
sed 's/replicas: 0/replicas: 1/' config/deploy/doks/base/deployment-map-translator.yaml \
  | kubectl -n "${NS}" apply -f -
kubectl -n "${NS}" set image "deploy/metar-map-translator" "translator=${API_IMG}"
kubectl -n "${NS}" set env "deploy/metar-api" "LIVE_MAP_REFRESH=0"
# Image updates do not add env from the API manifest. Without this, the API
# keeps an empty in-memory cache while the translator writes DATABASE_URL.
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
kubectl -n "${NS}" rollout status "deploy/metar-map-translator" --timeout="${TIMEOUT}"

kubectl -n "${NS}" rollout status "deploy/metar-api" --timeout="${TIMEOUT}"
kubectl -n "${NS}" rollout status "deploy/metar-frontend" --timeout="${TIMEOUT}"
kubectl -n "${NS}" rollout status "deploy/metar-worker" --timeout="${TIMEOUT}"

echo "DOKS rollout complete:"
kubectl -n "${NS}" get deploy metar-api metar-frontend metar-worker metar-map-translator \
  -o jsonpath='{range .items[*]}{.metadata.name}{"\t"}{range .spec.template.spec.containers[*]}{.name}={.image}{" "}{end}{"\n"}{end}'
