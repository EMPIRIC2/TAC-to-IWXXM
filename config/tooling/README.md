# Tooling config

Shared formatter and lint settings for the monorepo.

| File | Tool |
|------|------|
| `prettier.json` | Prettier options |
| `prettierignore` | Reference ignore list (scripts use `.gitignore` plus path globs) |
| `eslint.config.js` | ESLint: types, accessibility and size rules (root `pnpm run lint:js`) |
| `eslint-suppressions.json` | Older ESLint cases, counted per file. `scripts/ci/check_eslint_suppressions.py` fails when a rule gets more cases or a listed file gets longer |
| `stylelint.json` | Stylelint for CSS (root `pnpm run lint:css`) |
| `yamllint.yml` | yamllint (pre-commit) |
| `gitleaks.toml` | gitleaks (pre-commit) |
| `importlinter.ini` | import-linter layer contracts |
| `knip.json` | Knip unused files/deps (`pnpm run check:knip`) |
| `.dependency-cruiser.cjs` | dependency-cruiser import rules (`pnpm run check:depcruise`) |

### Website size rules

A file has at most 300 lines, a function 60 lines and a complexity of 10. Older
cases are in `eslint-suppressions.json`. When you make one smaller, ESLint tells
you to remove its entry:
`pnpm run lint:js --prune-suppressions`.

### JS dependency hygiene (Knip + dependency-cruiser)

Reports go to `.quality-reports/` (git-ignored). Known allowlists in `knip.json`:

- `apps/frontend/src/generated/**` stays out of ESLint, Prettier, coverage, and
  the depcruise graph (OpenAPI codegen output). Knip does not see it (`.d.ts`).
- The root `ignoreDependencies` lists tools that only `config/tooling` names.
- `apps/frontend` `ignoreDependencies` lists packages that only CSS
  `@import` uses. Remove the package and its entry together.
- Unused exports/types in `apps/frontend/src/**` are not gated yet
  (`ignoreIssues`; about 200 findings). Other workspaces fail on unused exports.

Root `package.json` and `.pre-commit-config.yaml` point here. Do not add new
copies of these files at the repository root.
