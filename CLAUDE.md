# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Workspace

This is an Nx monorepo (Nx 24) with no `libs/` content yet — all code lives under `apps/`. The projects are:

- **`micah-site`** — the real, actively developed application. An Angular 21 app (standalone components, Angular Material + CoreUI) that is Micah's personal site, with `home`, `videos`, and `pictures` routes (`apps/micah-site/src/app/app.routes.ts`). Deployed by CI (synced to the `micahmatheson.com` S3 bucket on push to `main`).
- **`jeannine-site`** — an Angular 22 site for Jeannine Casselman, a Boston public interest attorney. Standalone components, Tailwind CSS v4 (theme tokens in `src/styles.css`, PostCSS via `.postcssrc.json`), and FontAwesome icons. Editable copy and contact details live in `src/app/content/`; the intake form's `IntakeService` is a stub with no backend. Serves on port 4400. Its e2e suite runs axe-core accessibility scans. On pushes to `main` where it's affected, CI publishes it via `nx publish jeannine-site-infra`.
- **`jeannine-site-infra`** — AWS CDK app for jeannine-site hosting (private S3 bucket + CloudFront with OAC, ACM cert, Route 53 apex/`www` aliases, security headers/CSP), deployed to us-east-1. Targets: `synth`, `diff`, `deploy` (run `cdk` in the project dir), and `publish` (builds jeannine-site, syncs it to the bucket with cache headers, invalidates CloudFront). The stack also defines the `jeannine-site-github-deploy` role that CI assumes through GitHub OIDC (publish-only permissions); infrastructure changes are still deployed manually with `nx deploy jeannine-site-infra`. If the site adds an external origin (e.g. an intake API), update the CSP in `src/lib/jeannine-site-stack.ts`.
- **`most-classified-city-by-region`** — a uv-managed Python app (flat `most_classified_city_by_region/` package, `tests/`, `uv.lock`), wired into Nx by the `@nxlv/python` plugin (registered in `nx.json` with `packageManager: uv`). Targets: `install` (uv sync), `lint` (ruff check), `format` (ruff format), `test` (pytest + coverage, reports under root `reports/` and `coverage/`), `build` (uv build into `{projectRoot}/dist`), and `add`/`remove`/`update`/`lock` for dependencies — use `nx add most-classified-city-by-region --name=<pkg>` rather than editing `pyproject.toml` by hand. Python is pinned in `.python-version`; CI installs uv with `astral-sh/setup-uv`. No deploy step.
- **`plaid-sample`** — an Angular app scaffold, currently unmodified Nx boilerplate (`nx-welcome.component.ts`). Despite the name, no Plaid SDK is wired in yet.
- **`plaid-sample-api`** — a NestJS API scaffold, currently unmodified Nx/Nest boilerplate (`AppController`/`AppService` returning `{ message: 'Hello API' }`).

Treat `plaid-sample*` as a starting point, not a reference implementation — don't assume existing patterns there are intentional/final.

## Commands

Always run tasks through `nx` rather than the underlying tool directly (e.g. `ng`, `jest`, `playwright` binaries).

```bash
# Serve an app locally
nx serve micah-site            # Angular dev server on http://localhost:4200
nx serve plaid-sample-api      # Nest API on http://localhost:3000/api

# Build
nx build <project>             # e.g. nx build micah-site

# Lint
nx lint <project>
nx run-many -t lint            # all projects

# Unit tests (Jest)
nx test <project>
nx test <project> -t "<test name pattern>"   # single test by name
nx test <project> --testFile=<path>          # single spec file

# E2E tests (Playwright for Angular apps, Jest for plaid-sample-api-e2e)
nx e2e <project>-e2e           # e.g. nx e2e micah-site-e2e

# Run only what's affected by local changes vs main (mirrors CI)
nx affected -t lint test build --parallel=3
```

CI (`.github/workflows/ci.yml`) runs exactly `nx affected -t lint test build --parallel=3` against `origin/main`, then on pushes to `main` tags a version and deploys `dist/apps/micah-site/browser` to S3 (with access-key secrets) and, if `jeannine-site` is affected, publishes it using the OIDC role. There is no build-artifact deploy step for `plaid-sample`/`plaid-sample-api`.

## Commits

Commit messages must follow Conventional Commits (`@commitlint/config-conventional`, configured in `commitlint.config.mjs`). A lefthook `commit-msg` hook (`lefthook.yml`) runs commitlint and rejects non-conforming messages. `npm run commit` opens the commitizen prompt, which reads the same rules. Hooks are installed by lefthook's npm postinstall (or `npx lefthook install`).

## Architecture notes

- Module boundaries are enforced via `@nx/enforce-module-boundaries` in `.eslintrc.json`, but `depConstraints` currently allow any tagged project to depend on any other — tags aren't yet used to partition the graph.
- Each app owns its own `jest.config.ts` / `tsconfig*.json`; there's no shared app-level config beyond the root `jest.preset.js` and `tsconfig.base.json`.
- `micah-site` static assets (photos) live in `apps/micah-site/src/assets/`.
- Use the Nx MCP server tools when available (`nx_workspace`, `nx_project_details`, `nx_docs`) to inspect the live project graph or look up Nx configuration/best-practice questions instead of assuming — see `AGENTS.md` for the same guidance.
