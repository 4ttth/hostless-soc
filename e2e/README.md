# End-to-end tests

`npm run test:e2e` starts the app (`vite dev --mode e2e`, port 3100) with **mocked models** against its
own local database and bucket in `.cloudflare/e2e` (never the dev data in `.cloudflare/state`).

- `global-setup.ts` wipes and seeds that database (`scripts/e2e-world.mts setup`): the people and groups
  in `scripts/e2e/world-data.mts`, then signs in Kyle, Ana, Paolo and Admin through the real login form.
- Flows that need server state (a held message, a plan with a quorum, a check-in window) call
  `fixture(name, args)`, which runs `scripts/e2e/fixtures.mts` against the same database.
- Every flow runs at 375px (`mobile`) and 1280px (`desktop`). Screenshots land in `e2e/screenshots/`.
- `expectAccessible()` fails on serious or critical axe-core violations.

With a dev server already on :3100 (`HOSTLESS_E2E=1 npx vite dev --port 3100 --mode e2e`), Playwright reuses
it, which is much faster on repeat runs.
