# Changelog — the latest work on Murengeti Lab System, read from its repository

Written by a script from the repository's own history, so this list keeps up as the project does.

  515 commits · first 2026-09-20 · latest 2026-12-23

  2026-12-23  Privacy: nginx keeps only critical error lines, which no longer quote a request's query string (a student search) in the deploy logs when the backend is out of reach
  2026-12-23  Inventory import: the card says equipment of any kind (the Type column, a laptop if none) and that an untagged row gets a made-up tag; the warning says 'no tag found'
  2026-12-23  Accessibility: on phones the file input in a page's actions takes the full row, so Inventory's import no longer scrolls sideways at 320 px
  2026-12-23  Accessibility: card grids never get wider than the screen (minmax(min(Npx, 100%), 1fr)), so Projects repository no longer scrolls sideways at 320 px
  2026-12-23  Privacy: the backend's access log drops query strings, as nginx's does, so a student search never puts a name in the deploy logs
  2026-12-23  Railway config SDK: railway 3.22.0 -> 3.23.1 (config plan: already up to date; the live setup does not change)
  2026-12-23  Frontend: vite 8.4.2 -> 8.4.4 (rolldown 1.5.0, postcss 8.5.35; build fixes only)
  2026-12-23  Backend: uvicorn 0.56.0 -> 0.58.0 (opt-in lame-duck shutdown; auto still picks httptools + uvloop, as zttp/zuvloop are not installed)
  2026-12-23  Frontend: puppeteer-core 26.1.0 -> 26.2.0 for the smoke test (Chrome 160 protocol; @puppeteer/browsers 3.3.3, yargs-parser 22.0.1)
  2026-12-23  Frontend: @types/react 19.3.3 -> 19.3.4 (type definitions only; tsc strict passes unchanged)
  2026-12-23  Frontend: @fontsource/fraunces 5.3.1 -> 5.3.2 (font package refresh; nothing else in the lock changes)
  2026-12-23  Backend: pyyaml 6.0.4 -> 6.0.5 (comes with uvicorn[standard]; base-60 integer parsing limited, CVE-2026-142207)

From anywhere in this terminal, `updates` shows the same for every project.
