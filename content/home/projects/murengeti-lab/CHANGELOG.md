# Changelog — the latest work on Murengeti Lab System, read from its repository

Written by a script from the repository's own history, so this list keeps up as the project does.

  465 commits · first 2026-09-20 · latest 2026-12-10

  2026-12-10  Backend image: the security upgrade runs with debconf's noninteractive frontend
  2026-12-10  Dashboard: the date picker opens on the day being shown and marks it as chosen, not today
  2026-12-10  Accessibility: the date picker's days are named with the full date, the chosen day is pressed, today is current, and month changes are announced
  2026-12-10  Equipment import: a confirm body of the wrong shape is refused with 400, not reported as a failed save
  2026-12-10  Images: install Debian/Alpine security updates on every deploy and drop pip from the backend image
  2026-12-09  Accessibility: errors from a roster import, an equipment import and the resource rotation are announced (role=alert)
  2026-12-09  Accessibility: errors on the projects repository page, the export menu and the uploads page are announced (role=alert, as every other error)
  2026-12-09  Accessibility: 'nothing matches' after a search or filter is a status message, so a screen reader announces it (WCAG 4.1.3)
  2026-12-09  Accessibility: the ten messages that confirm an action worked are status messages, so a screen reader announces them (WCAG 4.1.3)
  2026-12-09  Projects: number a repository read before checking for a code host, so a read still out when the connection goes cannot land
  2026-12-09  Projects: show only the newest repository read, so a slow older one cannot put another term's or host's comparison on the page
  2026-12-09  architecture.md: full stop between two sentences in the Security row

From anywhere in this terminal, `updates` shows the same for every project.
