# Frontend Dockerfile — monorepo root context (deploy.md §Docker Build Context)
# Development stage
FROM node:22-alpine AS dev

WORKDIR /workspace

# Compose prepare-config.sh needs bash|sh + python3 (Alpine node image has neither by default).
RUN apk add --no-cache bash python3

RUN corepack enable

# Run as the node user (uid 1000) of the base image. It owns /workspace, because
# Vite writes its cache to node_modules.
RUN chown node:node /workspace
USER node

# Workspace metadata (layer cache)
COPY --chown=node:node package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY --chown=node:node packages/shared/package.json packages/shared/package.json
COPY --chown=node:node packages/live-map-geometry/package.json packages/live-map-geometry/package.json
COPY --chown=node:node apps/frontend/package.json apps/frontend/package.json

RUN pnpm install --frozen-lockfile --filter @metar/frontend...

COPY --chown=node:node packages/shared packages/shared
COPY --chown=node:node packages/live-map-geometry packages/live-map-geometry
COPY --chown=node:node apps/frontend apps/frontend

WORKDIR /workspace/apps/frontend

EXPOSE 8000

CMD ["pnpm", "exec", "vite", "--host", "0.0.0.0", "--port", "8000"]

# Build stage
FROM node:22-alpine AS builder

WORKDIR /workspace

RUN corepack enable

# Accept build arguments for Vite environment variables
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY
ARG VITE_APP_URL
ARG VITE_API_BASE_URL
# CI passes github.sha; without this ARG/ENV pair the build-arg was dropped and
# <meta name="deploy-mark"> kept its placeholder (tests/live/test_deploy_mark.py).
ARG VITE_FRONTEND_DEPLOY_MARK

ENV VITE_SUPABASE_URL=${VITE_SUPABASE_URL}
ENV VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY=${VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY}
ENV VITE_APP_URL=${VITE_APP_URL}
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
ENV VITE_FRONTEND_DEPLOY_MARK=${VITE_FRONTEND_DEPLOY_MARK}

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY packages/shared/package.json packages/shared/package.json
COPY packages/live-map-geometry/package.json packages/live-map-geometry/package.json
COPY apps/frontend/package.json apps/frontend/package.json

RUN pnpm install --frozen-lockfile --filter @metar/frontend...

COPY packages/shared packages/shared
COPY packages/live-map-geometry packages/live-map-geometry
COPY apps/frontend apps/frontend

WORKDIR /workspace/apps/frontend

# Generate runtime config.json from VITE_* build args (Alpine lacks bash for
# prepare-config.sh; Docker build uses repo root context).
RUN node -e "\
const fs = require('fs'); \
const publishable = process.env.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY || ''; \
const cfg = { \
  environment: 'prod', \
  api: { \
    baseUrl: process.env.VITE_API_BASE_URL || '', \
    frontendUrl: process.env.VITE_APP_URL || '', \
    corsOrigins: process.env.VITE_APP_URL ? [process.env.VITE_APP_URL] : [], \
  }, \
  supabase: { \
    url: process.env.VITE_SUPABASE_URL || '', \
    ...(publishable ? { publishableKey: publishable } : {}), \
  }, \
}; \
fs.mkdirSync('public', { recursive: true }); \
fs.writeFileSync('public/config.json', JSON.stringify(cfg, null, 2) + '\\n'); \
"

RUN pnpm exec vite build

# Production stage: nginx as uid 101 on port 8080
FROM nginxinc/nginx-unprivileged:alpine AS production

COPY --from=builder /workspace/apps/frontend/dist /usr/share/nginx/html
# The base image fills in ${CSP_CONNECT_SRC} at start and writes conf.d/default.conf.
COPY apps/frontend/nginx.conf /etc/nginx/templates/default.conf.template
COPY --chmod=755 apps/frontend/nginx-connect-src.envsh /docker-entrypoint.d/18-connect-src.envsh

USER 101

EXPOSE 8080
