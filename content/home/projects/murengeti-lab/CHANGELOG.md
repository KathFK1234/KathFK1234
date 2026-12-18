# Changelog — the latest work on Murengeti Lab System, read from its repository

Written by a script from the repository's own history, so this list keeps up as the project does.

  501 commits · first 2026-09-20 · latest 2026-12-18

  2026-12-18  Import notes: tags and their rows are paired strictly, so a mismatch would fail instead of naming another row's kind
  2026-12-18  README: the inventory import line covers every kind of equipment and says a repeat takes the next free number
  2026-12-18  Equipment import notes: each piece is called by its own kind (a headphone, not a laptop), and a repeat's number is the next free one, named nowhere
  2026-12-18  Equipment import: a tag is kept as the file gives it; only the lab's laptop labels are written as tl-0922 (HDP-001 on a headphone was saved as tl-001)
  2026-12-18  Privacy: pypdf's warnings, which quote a damaged PDF (a roster's names), no longer reach the deploy logs
  2026-12-18  Railway settings SDK: railway 3.21.0 -> 3.22.0 (sandbox additions only; the settings plan is unchanged)
  2026-12-18  README: PostgreSQL 18 for deployment, the version Railway runs and CI tests (was '14+', never tested)
  2026-12-18  docker-compose: PostgreSQL 16 -> 18, the version production and CI run (volume mounted where 18 keeps its data, under a new name)
  2026-12-18  Railway settings SDK: railway 3.20.3 -> 3.21.0 (checks the Railway CLI is 5.42.1 or newer; the settings plan is unchanged)
  2026-12-18  Frontend smoke test: puppeteer-core 26.0.0 -> 26.1.0 (Chrome 159; @puppeteer/browsers 3.3.2, ws 8.23.2)
  2026-12-18  Backend: fastapi 0.165.2 -> 0.167.0 (lifespan dependencies and Annotated dependencies in dependencies= lists; the OpenAPI schema is unchanged)
  2026-12-18  Backend: pypdf 7.3.0 -> 7.3.1 (security: limits on /ToUnicode CMap work, named destinations and outline work)

From anywhere in this terminal, `updates` shows the same for every project.
