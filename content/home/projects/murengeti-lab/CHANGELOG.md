# Changelog — the latest work on Murengeti Lab System, read from its repository

Written by a script from the repository's own history, so this list keeps up as the project does.

  495 commits · first 2026-09-20 · latest 2026-12-18

  2026-12-18  README: PostgreSQL 18 for deployment, the version Railway runs and CI tests (was '14+', never tested)
  2026-12-18  docker-compose: PostgreSQL 16 -> 18, the version production and CI run (volume mounted where 18 keeps its data, under a new name)
  2026-12-18  Railway settings SDK: railway 3.20.3 -> 3.21.0 (checks the Railway CLI is 5.42.1 or newer; the settings plan is unchanged)
  2026-12-18  Frontend smoke test: puppeteer-core 26.0.0 -> 26.1.0 (Chrome 159; @puppeteer/browsers 3.3.2, ws 8.23.2)
  2026-12-18  Backend: fastapi 0.165.2 -> 0.167.0 (lifespan dependencies and Annotated dependencies in dependencies= lists; the OpenAPI schema is unchanged)
  2026-12-18  Backend: pypdf 7.3.0 -> 7.3.1 (security: limits on /ToUnicode CMap work, named destinations and outline work)
  2026-12-18  Backend: idna 3.21 -> 3.22 (the Bidi Rule is applied to every label of a domain with a right-to-left label)
  2026-12-18  Backend: uvloop 0.23.0 -> 0.24.0 (libuv 1.53.0; a socket closed early by its transport is no longer closed twice)
  2026-12-15  Equipment import preview: a repeated tag's note no longer promises a number the import may not use
  2026-12-15  Backend: psycopg 3.3.9 -> 3.3.10 (out-of-range numbers raise DataError instead of being sent wrong; leaked prepared statements fixed)
  2026-12-15  Accessibility: an import preview's summary is announced when it appears, on the Inventory and Students pages
  2026-12-15  Database: PostgreSQL ends a statement of the backend's that runs past a minute, so a stuck one cannot hold a pooled connection; migrations are not limited

From anywhere in this terminal, `updates` shows the same for every project.
