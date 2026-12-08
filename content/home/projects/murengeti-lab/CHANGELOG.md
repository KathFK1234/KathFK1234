# Changelog — the latest work on Murengeti Lab System, read from its repository

Written by a script from the repository's own history, so this list keeps up as the project does.

  435 commits · first 2026-09-20 · latest 2026-12-08

  2026-12-08  Backend: when Railway starts it as root for the volume, hand the volume to appuser and run migrations and the server as appuser
  2026-12-08  README: list the per-address sign-in and sign-up limits, and that the counts start again on restart
  2026-12-08  Throttles forget addresses with no recent attempts once a period, instead of keeping each one until it comes back
  2026-12-08  Test that a session token signed with another key, run out, unsigned or missing its claims is refused
  2026-12-08  Have Dependabot open a weekly pull request when a CI action has a release at least a week old
  2026-12-08  Upgrade httpx2 and httpcore2 2.16.2 -> 2.17.0, which Starlette's test client uses
  2026-12-07  Keep plain .sql dumps and registry login files out of the Docker build context
  2026-12-07  Ignore .npmrc, .netrc and .pypirc, which hold registry tokens or passwords
  2026-12-07  make lock: take only releases at least a week old, and refuse a pip that cannot
  2026-12-07  make clean: also remove the test cache and build output under backend/ and frontend/dist
  2026-12-07  Remove the styles for 26 classes no page uses any more
  2026-12-07  README: start the frontend locally with npm ci, which never rewrites the lock

From anywhere in this terminal, `updates` shows the same for every project.
