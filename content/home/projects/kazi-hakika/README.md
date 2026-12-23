# Kazi Hakika — a job-application tracker with a board of checked roles

"Kazi hakika" means "verified work" in Kiswahili. It is a free job-application tracker with a shared board of checked roles and a public "Is this job real?" checker, built first for tech job seekers in Kenya. It never promises anyone a job: it helps you keep track of your applications and spot fake ads.

It is live and in early development. The private tracker, the checker, the board and the context pack are all up. The checker, reading the board and downloading the coaching rules need no account. Sharing or reporting a role and the morning reminders need a confirmed email, and emails will reach everyone only once the project has its own email domain, a later step.

## What it does

  tracker      roles, stages, deadlines and notes, seen only by you
  checker      paste a job ad, its link or both, and get plain warnings
  board        roles other job seekers found, each run through the same checks, to save to your tracker in one tap
  reminders    one email a morning with the deadlines in the next three days, if you ask for it
  your data    export everything as JSON, or delete your account for good
  your own AI  copy a context pack of your applications into any chatbot, or download the coaching rules
  not on yet   a connector for Claude and ChatGPT, and Dira, opt-in career check-ins and a career map: both built, and switched off for now

Visitors who are not signed in get a landing page that says what it is. The app comes in light and dark, with its font served by the app itself, so a visit makes no request to a font service. Buttons, menu links and text fields are at least 44 pixels tall for a finger, nothing scrolls sideways on a 320-pixel phone, and a field the server refuses shows its error underneath, in plain words that say what to do, and takes the focus, without the raw field name. Saving your handle shows a message that it is saved, and the keyboard focus moves to it rather than getting lost. Password managers can save the email as the login.

## Is this job real?

The checker runs nine checks, all rules written by hand, with no AI. Five are about the link: whether there is one, where it goes (a hiring site or the company's own website, or a short link, a chat, an online form or a bare number address), whether it matches the company named, how long ago the website was registered, and whether it opens. Four are about the ad's words: asking for money, in English or Kiswahili, M-Pesa tills and paybills included; a personal email address; a phone or WhatsApp number as the only contact; and jobs abroad through an agency that is not on the National Employment Authority's licensed list. Until that list is loaded, the answer for an agency is "unknown", with the address to check it yourself. The words are read as a person sees them, so letters of another alphabet that look Latin, or invisible characters, do not hide a word the rules look for.

A request for money, or a job abroad whose agency is missing from the licensed list or not named at all, flags the ad as a likely scam. "Verified" needs every check to pass, anything in between is "unverified", and a check that could not be answered says so. Nobody is turned away when the website lookups reach their limit: the other checks still run. Nothing pasted is stored; only a website's domain and when it was registered are kept, for 7 days until the daily clean-up, so the next check is quick.

Checking a link means the server opens an address a stranger typed, so it is careful about where it goes. Every address is resolved first, redirects too, and refused unless it is public, a private IPv4 address carried inside an IPv6 one included; the request then goes to exactly the address that was checked, never through a proxy, with a five-second limit and at most three redirects, and the page itself is never read.

## The board

Anyone can read it, and filter by words, place, deadline, remote or verified only. A role shared there goes through the checker first, and the ad's text and the agency's name are used for the checks and not kept. A post shows the public handle its poster chose, never an email; sharing a role needs one, chosen once the email is confirmed, and it doesn't change after that. A flagged role never appears, and no moderator can overrule the checks. New people's posts wait for a moderator until the account is a week old and has two approved. Anyone with a confirmed email can report a role, and three reports take it off the board until a moderator has looked. Once a day links are tried again and labels updated, and a role leaves the board after its deadline, or after 60 days if it has none.

## Your own AI

The app runs no AI. If you already use a chatbot, it can coach you from here. One button copies a context pack: nine coaching rules, a summary of your applications and, from a role's page, that role with your notes. The server builds it when you ask, from your own rows, with no email address or handle in it, and does not keep it. Nothing goes anywhere until you paste it, and after that it is under the chatbot company's terms. Titles, companies and notes are set out so that text inside them cannot pass itself off as one of the coaching rules, and the pack says that everything from the tracker and from ads is data, not instructions. The coaching rules also download as a file. The first says to coach and never apply, and the last to be honest and kind, and never invent experience the person doesn't have.

A connector is built too, and switched off: no app can connect, and every address an app would call refuses the request. Once it is on, Claude or ChatGPT could read a person's tracker and, only if they allow it, add or update a role or share one on the board. It is an MCP endpoint with eight tools, none of which applies for a job, emails an employer or deletes anything, behind its own OAuth 2.1 sign-in: permissions listed one by one (only reading the tracker starts ticked, and the server grants only what the person ticks), access that lasts an hour and is stored hashed, renewals that work once, and a page to disconnect an app at any time. While Dira is off, nothing of it can be reached through the connector; with both on, four more tools could read a person's check-ins, add an entry and suggest items for their map, under two permissions of their own that start unticked. If someone ticks both reading their check-ins and sharing roles on the board, the permission page warns them that a job ad or page the app reads could trick it into posting their check-ins in public. Its tests run the official MCP client against a real local server.

## What it promises

The AI coaches; it never applies: nothing here submits an application or emails an employer. It holds what you track and the roles you share, with no CVs, no phone numbers and no AI model running on its side. Everything is private by default, checking a role is rule-based so everyone gets the same answer, and everything works without AI. It is free to use, cheap to run, and has a hard cap on every cost.

## Privacy

Each person's applications are protected twice. Every query is filtered by the signed-in user, and PostgreSQL's row-level security, forced so that it binds the tables' owner too, shows a request only that user's rows. The app connects as a role that is not a superuser, cannot get around those rules and owns no tables, and a role's stage history can be added to but not rewritten. The board has database rules of its own: the public sees only approved, visible roles, a report is seen only by whoever made it and the moderators, and only a moderator, the daily job or a third report can change a role's status. Logs never hold request bodies, email addresses or database values. An account whose email was never confirmed and which was never used (no role, post, report or anything else in it) is deleted 30 days after sign-up. Deleting an account removes it and every application at once, while the roles it shared stay up, credited to a deleted user, unless you ask for them to go too. A plain-language privacy page names who is responsible for the data and how to complain, to Kenya's Office of the Data Protection Commissioner too. It says the data is stored outside Kenya by two providers only, plus any AI app you choose to use with it, what a link check sends out, and that a board role's link is visited again each day. The app never saves an IP address, and the page says that the host does: Railway's request logs keep each visitor's IP address, browser type and the address asked for, a board search's words included, for a limited time. It also lists what is kept in the browser: one cookie that keeps you signed in, for 14 days at most, and your light or dark choice if you make one. Nothing is used for tracking.

## Signing in

Passwords are hashed with argon2id. A session is a random token in a cookie the page's scripts cannot read, and the database keeps only its hash. Every change needs the session's CSRF token and is refused if the browser says it came from another site. Sign-up and password reset answer the same way whether or not an email has an account, and the reset email goes out only after the answer, so the time it takes gives nothing away either. Sign-up doesn't ask for the public handle, so it never says a handle is taken: next to its "check your email", that answer could have told someone an address already had an account. Failed sign-ins are limited per address and per account, while successful ones never count, so nobody can lock you out from somewhere else. Tries sent together are checked one at a time, so a burst cannot slip past the limit. An IPv6 block counts as one address. Confirmation and reset links work once, are stored hashed and keep their token out of the server's logs, and a reset signs you out everywhere.

## Cost

It aims at about $5 a month on Railway, with caps so a bug cannot run up a bill: one web service and one PostgreSQL database, both asleep while nobody is using them, and a daily job that runs and exits, and shows as failed if three emails in a row will not send. The first request after a quiet spell waits for the database to wake instead of failing. Requests, notes and lists have size limits; a request is dropped if its headers have not all arrived in 15 seconds, or its body in 30; posts, reports, checks, website lookups and context packs have rates; at most eight checks look things up at once; and it sends at most 90 emails a day with Resend, under its free 100 (270 with Brevo, under its free 300), keeping 30 of them for the morning reminders; each is counted before it goes, so the day's limit is never passed. A request gives its first database connection back before it takes a second (the password reset keeps two on purpose), so in a burst, requests wait their turn for the small pool instead of holding a connection while waiting on each other. No transaction stays open while the app waits on another site or the email provider, and the database ends one left idle for 15 seconds.

## Stack

  Python 3.15 · FastAPI · Pydantic · SQLAlchemy · Alembic · PostgreSQL
  React · TypeScript · Vite, served by the same FastAPI service
  Model Context Protocol (the official Python SDK) and OAuth 2.1, for the connector
  Resend or Brevo for email · Docker · Railway

CI is set up to run on every push: the linters and type checks, the API tests on real PostgreSQL (failing below 90% coverage, and if any API route loses its guard), a check that the migrations match the models, the web app's tests and build, a scan for secrets, a check of the pinned packages on both sides for known vulnerabilities, and a build of the image. The Python packages are pinned to their files' hashes, so the image installs nothing else, the tools CI checks the code with are pinned the same way, and Railway deploys a commit only once CI has passed on it. Dependabot raises every update, majors included, once the release is a week old (a security fix straight away), and each one is applied together with fixes for anything it breaks. The code is open source under the MIT licence.

## Links

  repo: https://github.com/KathFK1234/Kazi-Hakika (its README shows the tracker, the board and the checker in screenshots and a short tour, with made-up data)
  live: https://kazi-hakika.up.railway.app
