# Kazi Hakika — a job-application tracker with a board of checked roles

"Kazi hakika" means "verified work" in Kiswahili. It is a free job-application tracker with a shared board of checked roles and a public "Is this job real?" checker, built first for tech job seekers in Kenya. It never promises anyone a job: it helps you keep track of your applications and spot fake ads.

It is live and in early development. The private tracker, the checker and the board are all up. The checker and reading the board need no account. Sharing or reporting a role and the morning reminders need a confirmed email, and emails will reach everyone only once the project has its own email domain, a later step.

## What it does

  tracker      roles, stages, deadlines and notes, seen only by you
  checker      paste a job ad, its link or both, and get plain warnings
  board        roles other job seekers found, each run through the same checks, to save to your tracker in one tap
  reminders    one email a morning with the deadlines in the next three days, if you ask for it
  your data    export everything as JSON, or delete your account for good
  not on yet   Dira, opt-in career check-ins: built, and switched off for now
  coming later a connector so your own AI assistant can help with your applications

Visitors who are not signed in get a landing page that says what it is. The app comes in light and dark, with its font served by the app itself, so a visit makes no request to a font service. Buttons, menu links and text fields are at least 44 pixels tall for a finger, nothing scrolls sideways on a 320-pixel phone, and a field the server refuses shows its error underneath and takes the focus, without the raw field name. Password managers can save the email as the login.

## Is this job real?

The checker runs nine rules, written by hand, with no AI. Five are about the link: whether there is one, where it goes (a hiring site or the company's own website, or a short link, a chat, an online form or a bare number address), whether it matches the company named, how long ago the website was registered, and whether it opens. Four are about the ad's words: asking for money, in English or Kiswahili, M-Pesa tills and paybills included; a personal email address; a phone or WhatsApp number as the only contact; and jobs abroad through an agency that is not on the National Employment Authority's licensed list. Until that list is loaded, the answer for an agency is "unknown", with the address to check it yourself.

A request for money, or an agency missing from the licensed list, flags the ad as a likely scam. "Verified" needs every rule to pass, anything in between is "unverified", and a rule that could not be answered says so. Nobody is turned away when the website lookups reach their limit: the other rules still run. Nothing pasted is stored; only a website's domain and when it was registered are kept for a while, so the next check is quick.

Checking a link means the server opens an address a stranger typed, so it is careful about where it goes. Every address is resolved first, redirects too, and refused unless it is public; the request then goes to exactly the address that was checked, with a five-second limit and at most three redirects, and the page itself is never read.

## The board

Anyone can read it, and filter by words, place, deadline, remote or verified only. A role shared there goes through the checker first, and the ad's text and the agency's name are used for the checks and not kept. A post shows the handle its poster chose, never an email. A flagged role never appears, and no moderator can overrule the rules. New people's posts wait for a moderator until the account is a week old and has two approved. Anyone with a confirmed email can report a role, and three reports take it off the board until a moderator has looked. Once a day links are tried again and labels updated, and a role leaves the board after its deadline, or after 60 days if it has none.

## The rules it keeps

The AI coaches; it never applies: nothing here submits an application or emails an employer. It holds what you track and the roles you share, with no CVs, no phone numbers and no AI model running on its side. Everything is private by default, checking a role is rule-based so everyone gets the same answer, and everything works without AI. It is free to use, cheap to run, and has a hard cap on every cost.

## Privacy

Each person's applications are protected twice. Every query is filtered by the signed-in user, and PostgreSQL's row-level security, forced so that it binds the tables' owner too, shows a request only that user's rows. The app connects as a role that is not a superuser, cannot get around those rules and owns no tables, and a role's stage history can be added to but not rewritten. The board has database rules of its own: the public sees only approved, visible roles, a report is seen only by whoever made it and the moderators, and only a moderator, the daily job or a third report can change a role's status. Logs never hold request bodies, email addresses or database values. An account whose email was never confirmed and which never tracked a role is deleted 30 days after sign-up, and deleting an account removes it and every application at once, while the roles it shared stay up, credited to a deleted user, unless you ask for them to go too. A plain-language privacy page names who is responsible for the data and how to complain, to Kenya's Office of the Data Protection Commissioner too, says the data is stored outside Kenya by two providers only and what a link check sends out, and lists what is kept in the browser: one cookie that keeps you signed in, for 14 days at most, and your light or dark choice if you make one. Nothing is used for tracking.

## Signing in

Passwords are hashed with argon2id. A session is a random token in a cookie the page's scripts cannot read, and the database keeps only its hash. Every change needs the session's CSRF token and is refused if the browser says it came from another site. Sign-up and password reset answer the same way whether or not an email has an account. Failed sign-ins are limited per address and per account, while successful ones never count, so nobody can lock you out from somewhere else. Confirmation and reset links work once, are stored hashed and keep their token out of the server's logs, and a reset signs you out everywhere.

## Cost

It aims at about $5 a month on Railway, with caps so a bug cannot run up a bill: one web service that sleeps when nobody is using it, one PostgreSQL database, and a daily job that runs and exits. Requests, notes and lists have size limits; posts, reports, checks and website lookups have rates; at most eight checks look things up at once; and it sends at most 90 emails a day, under the email service's free 100, keeping 30 of them for the morning reminders.

## Stack

  Python 3.15 · FastAPI · Pydantic · SQLAlchemy · Alembic · PostgreSQL
  React · TypeScript · Vite, served by the same FastAPI service
  Resend for email · Docker · Railway

CI is set up to run on every push: the linters and type checks, the API tests on real PostgreSQL (failing below 90% coverage, and if any API route loses its guard), a check that the migrations match the models, the web app's tests and build, a scan for secrets, a check of the pinned packages on both sides for known vulnerabilities, and a build of the image. Dependabot raises every update, majors included, and each one is applied together with fixes for anything it breaks. The code is open source under the MIT licence.

## Links

  repo: https://github.com/KathFK1234/Kazi-Hakika
  live: https://kazi-hakika.up.railway.app
