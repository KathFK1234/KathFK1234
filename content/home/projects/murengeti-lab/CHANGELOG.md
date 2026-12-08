# Changelog — the latest work on Murengeti Lab System, read from its repository

Written by a script from the repository's own history, so this list keeps up as the project does.

  446 commits · first 2026-09-20 · latest 2026-12-08

  2026-12-08  Docs: the backend volume needs RAILWAY_RUN_UID=0 and start.sh drops to appuser; what the access log keeps
  2026-12-08  Upgrade opentelemetry-api 1.45.2 -> 1.45.3
  2026-12-08  Frontend access log: keep only the network part of a visitor's address, the path without its query string, and no browser details
  2026-12-08  Sign-up and profile: autocomplete on the person's own school name, full name and email (WCAG 1.3.5)
  2026-12-08  Import confirm: a mode that is a list or an object is refused with 400, not a server error
  2026-12-08  Remove the unused TERMS constant; terms are checked where they arrive (1 to 3)
  2026-12-08  CI: run the migrations and the PostgreSQL tests on PostgreSQL 18, the major version production runs
  2026-12-08  CI: run the browser smoke test once, on Python 3.12 that the image deploys, not on both versions
  2026-12-08  Count each sign-in, code, setup-key and password try before checking it, so guesses sent together cannot pass the limits
  2026-12-08  Emailed codes: count each try in one conditional update before comparing, so tries at the same moment cannot pass the limit
  2026-12-08  Backend image: appuser owns only the uploads folder, so the server cannot change its own code, migrations or start script
  2026-12-08  Backend: when Railway starts it as root for the volume, hand the volume to appuser and run migrations and the server as appuser

From anywhere in this terminal, `updates` shows the same for every project.
