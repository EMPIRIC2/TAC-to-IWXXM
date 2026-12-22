# F8 ingest worker — monorepo root context
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_LINK_MODE=copy

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        curl \
        ca-certificates \
        libxml2 \
        libxslt1.1 \
    && rm -rf /var/lib/apt/lists/* \
    && pip install --no-cache-dir uv

COPY pyproject.toml uv.lock ./
COPY packages/shared/pyproject.toml packages/shared/pyproject.toml
COPY packages/tac2iwxxm/pyproject.toml packages/tac2iwxxm/pyproject.toml
COPY packages/reference-lookup/pyproject.toml packages/reference-lookup/pyproject.toml
COPY packages/tac-decoding/pyproject.toml packages/tac-decoding/pyproject.toml
COPY packages/iwxxm-validate/pyproject.toml packages/iwxxm-validate/pyproject.toml
COPY packages/tac-validate/pyproject.toml packages/tac-validate/pyproject.toml
COPY packages/workflows/pyproject.toml packages/workflows/pyproject.toml
COPY apps/worker/pyproject.toml apps/worker/pyproject.toml

COPY packages/shared packages/shared
COPY packages/tac2iwxxm packages/tac2iwxxm
COPY packages/reference-lookup packages/reference-lookup
COPY packages/tac-decoding packages/tac-decoding
COPY packages/iwxxm-validate packages/iwxxm-validate
COPY packages/tac-validate packages/tac-validate
COPY packages/workflows packages/workflows
COPY apps/worker apps/worker
COPY vendor/schemas vendor/schemas

RUN ln -s /app/vendor/schemas /app/schemas \
    && uv sync --frozen --no-dev --package metar-worker

# Schematron engines. SaxonC-HE (saxonche, installed by uv sync) evaluates every
# official rule. The Rust validator (iwxxm_validate._rust) is the fallback and
# runs the Canadian profile. The build fails when Saxon cannot compile the rules
# of a release or the Rust validator does not import.
# The toolchain is removed in the same layer to keep the image small.
RUN apt-get update \
    && apt-get install -y --no-install-recommends build-essential \
    && curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs \
        | sh -s -- -y --profile minimal --default-toolchain stable \
    && . "$HOME/.cargo/env" \
    && uv pip install --python /app/.venv/bin/python maturin \
    && (cd packages/iwxxm-validate \
        && VIRTUAL_ENV=/app/.venv /app/.venv/bin/maturin develop --release \
            --manifest-path rust/Cargo.toml --uv) \
    && /app/.venv/bin/python -c "import iwxxm_validate._rust" \
    && /app/.venv/bin/python -c "from iwxxm_validate.schematron_saxon import saxon_ready as r; assert all(r(v) for v in ('2023-1', '2025-2', '3.0.0'))" \
    && uv pip uninstall --python /app/.venv/bin/python maturin \
    && rm -rf packages/iwxxm-validate/rust/target "$HOME/.cargo" "$HOME/.rustup" \
    && apt-get purge -y --auto-remove build-essential \
    && rm -rf /var/lib/apt/lists/*

ENV PATH="/app/.venv/bin:$PATH" \
    IWXXM_PROJECT_ROOT=/app \
    IWXXM_SCHEMAS_ROOT=/app/vendor/schemas/iwxxm

CMD ["python", "-m", "metar_worker"]
