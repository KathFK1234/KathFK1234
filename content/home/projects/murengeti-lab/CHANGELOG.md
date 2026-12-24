# Changelog — the latest work on Murengeti Lab System, read from its repository

Written by a script from the repository's own history, so this list keeps up as the project does.

  531 commits · first 2026-09-20 · latest 2026-12-24

  2026-12-24  Upgrade: opentelemetry-api 1.46.1 -> 1.46.2
  2026-12-24  Lessons, projects: of equal requests sent at the same moment only one is saved (the group or project row is locked while the rule is checked)
  2026-12-24  No connection: every page says the server could not be reached, in place of the browser's 'Failed to fetch'
  2026-12-24  Saved changes: when only the list cannot be read again, the message says it is saved, and an equipment import is not offered a second time
  2026-12-24  Forms: a second click or Enter while a record is being saved does not add it twice
  2026-12-24  Lessons, classes, students, exports, projects: an action that fails says so, with the server's reason
  2026-12-24  Pop-ups: Escape closes only the one on top, and adding a username keeps what was typed in the profile, so unsaved work is not lost
  2026-12-24  Resource rotation: a sheet is shown only for the lesson and equipment it was asked for, so its ticks cannot be saved for another lesson
  2026-12-24  Back4App, code hosts, Resend: a connection dropped before or during the answer counts as out of reach, not a 500 (a sign-in then falls back to the password known here)
  2026-12-24  Timetable import: 7 o'clock is the morning (7:30 - 8:30 was saved as 19:30 - 08:30), and a column whose time ends before it starts is left out with a warning
  2026-12-24  Lessons: a cancelled lesson cannot be put back onto a time another lesson has taken, and one recorded as cancelled needs no free time
  2026-12-24  Uploads: deleting a key such as import-² is 404, not a 500 (isdecimal, which is what int() takes, here and for Content-Length)

From anywhere in this terminal, `updates` shows the same for every project.
