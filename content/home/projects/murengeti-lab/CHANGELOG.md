# Changelog — the latest work on Murengeti Lab System, read from its repository

Written by a script from the repository's own history, so this list keeps up as the project does.

  406 commits · first 2026-09-20 · latest 2026-12-02

  2026-12-02  Say in the smoke test's output why its proxy answered 502, when the backend it passes /api to fails
  2026-12-02  Test that a PDF's own text is read for the import preview, with no stand-in for pypdf
  2026-12-02  Ignore plain .sql files as well as .dump and .sql.gz, since a pg_dump holds student records
  2026-12-02  Make frontend-install fail when package-lock.json does not match package.json, as npm ci in the image would
  2026-12-02  Drop the old MURENGETI_ variables from backend/.env.example, which the APP_NAME and ENVIRONMENT lines below overrode
  2026-12-02  Record in the architecture decisions that sign-up and sign-in timing can show whether an email has an account, accepted for now
  2026-12-02  Upgrade pypdf from 6.21.4 to 7.1.1, allowing 7.x in pyproject.toml
  2026-12-02  Update the frontend's locked packages within their ranges: react-router-dom 7.18.7, vite 8.3.8, puppeteer-core 25.18.1
  2026-12-02  Update ws, used by the smoke test's puppeteer-core, from 8.22.0 to 8.23.0 for GHSA-37g9-w4hg-h9qr
  2026-12-02  Update the backend's pinned packages to the newest releases their ranges allow
  2026-11-26  Say in the README how to go back after a Railway settings change that breaks a deploy
  2026-11-26  Say in the README that Railway settings are changed in .railway/railway.ts, not on the dashboard

From anywhere in this terminal, `updates` shows the same for every project.
