# Changelog — the latest work on Murengeti Lab System, read from its repository

Written by a script from the repository's own history, so this list keeps up as the project does.

  505 commits · first 2026-09-20 · latest 2026-12-23

  2026-12-23  Frontend: @fontsource/fraunces 5.3.1 -> 5.3.2 (font package refresh; nothing else in the lock changes)
  2026-12-23  Backend: pyyaml 6.0.4 -> 6.0.5 (comes with uvicorn[standard]; base-60 integer parsing limited, CVE-2026-142207)
  2026-12-23  Backend: pypdf 7.3.1 -> 7.4.0 (security limits on text extraction and articles; damaged PDFs still answer 422, never 500)
  2026-12-23  Backend: fastapi 0.167.0 -> 0.168.1 (@contextmanager dependencies; the OpenAPI schema is unchanged)
  2026-12-18  Import notes: tags and their rows are paired strictly, so a mismatch would fail instead of naming another row's kind
  2026-12-18  README: the inventory import line covers every kind of equipment and says a repeat takes the next free number
  2026-12-18  Equipment import notes: each piece is called by its own kind (a headphone, not a laptop), and a repeat's number is the next free one, named nowhere
  2026-12-18  Equipment import: a tag is kept as the file gives it; only the lab's laptop labels are written as tl-0922 (HDP-001 on a headphone was saved as tl-001)
  2026-12-18  Privacy: pypdf's warnings, which quote a damaged PDF (a roster's names), no longer reach the deploy logs
  2026-12-18  Railway settings SDK: railway 3.21.0 -> 3.22.0 (sandbox additions only; the settings plan is unchanged)
  2026-12-18  README: PostgreSQL 18 for deployment, the version Railway runs and CI tests (was '14+', never tested)
  2026-12-18  docker-compose: PostgreSQL 16 -> 18, the version production and CI run (volume mounted where 18 keeps its data, under a new name)

From anywhere in this terminal, `updates` shows the same for every project.
