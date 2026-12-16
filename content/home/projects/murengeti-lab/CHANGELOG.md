# Changelog — the latest work on Murengeti Lab System, read from its repository

Written by a script from the repository's own history, so this list keeps up as the project does.

  487 commits · first 2026-09-20 · latest 2026-12-15

  2026-12-15  Equipment import preview: a repeated tag's note no longer promises a number the import may not use
  2026-12-15  Backend: psycopg 3.3.9 -> 3.3.10 (out-of-range numbers raise DataError instead of being sent wrong; leaked prepared statements fixed)
  2026-12-15  Accessibility: an import preview's summary is announced when it appears, on the Inventory and Students pages
  2026-12-15  Database: PostgreSQL ends a statement of the backend's that runs past a minute, so a stuck one cannot hold a pooled connection; migrations are not limited
  2026-12-15  Equipment import: a laptop already in the inventory is left as it is when the list is imported again, and the preview says so
  2026-12-15  Equipment import: only a file's own problems are reported as the file's; a server failure while saving is a server error
  2026-12-15  Backend image: pip's run-as-root warning is turned off for the install and the uninstall, which run as root on purpose
  2026-12-15  CI: one job on Python 3.14, the version the image deploys; the backend requires 3.14 and the lock resolves for it alone
  2026-12-15  Sign-in: a session must name its sign-in, so signing out always ends it, the built-in account's included
  2026-12-15  Sign-in: a token without an expiry is refused, for sessions and for the emailed-code ticket
  2026-12-15  Tests: every database engine a test makes is disposed after it, and a connection left unclosed now fails the run
  2026-12-15  Backend image on Python 3.14: six CPython advisories in 3.12.16 are fixed only in newer Pythons; CI tests 3.11 and 3.14 and runs the image checks on 3.14

From anywhere in this terminal, `updates` shows the same for every project.
