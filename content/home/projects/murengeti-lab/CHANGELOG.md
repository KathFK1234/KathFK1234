# Changelog — the latest work on Murengeti Lab System, read from its repository

Written by a script from the repository's own history, so this list keeps up as the project does.

  417 commits · first 2026-09-20 · latest 2026-12-04

  2026-12-04  Upgrade puppeteer-core, which runs the smoke test, from 25.18.1 to 25.19.0
  2026-12-04  Upgrade httpx, used by the tests, from 0.28.1 to 0.29.0
  2026-12-04  Upgrade pypdf from 7.1.1 to 7.2.0
  2026-12-04  Let the frontend service sleep on Railway when nobody is using it, and wake on the next visit
  2026-12-04  Run the frontend's nginx with one worker process instead of one per CPU, to hold less memory on Railway
  2026-12-04  Load pypdf and openpyxl on first use, not when the backend starts, to hold less memory on Railway
  2026-12-04  Let the Dashboard's columns shrink, so it fits a 320 px screen with wider text spacing
  2026-12-04  Close the backend's pooled database connections when the server stops
  2026-12-04  Label the Inventory import's file input for screen readers
  2026-12-04  Put the row buttons on Lessons, Inventory and Projects beside the row's toggle, not inside its <summary>
  2026-12-04  Let CI be started by hand on main, since a run GitHub refused to start cannot be re-run
  2026-12-02  Say in the smoke test's output why its proxy answered 502, when the backend it passes /api to fails

From anywhere in this terminal, `updates` shows the same for every project.
