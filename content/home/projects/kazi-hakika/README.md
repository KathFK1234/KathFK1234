# Kazi Hakika — a job-application tracker with a board of checked roles

"Kazi hakika" means "verified work" in Kiswahili. It is a free job-application tracker with a shared board of checked roles and a public "Is this job real?" checker, built first for tech job seekers in Kenya. It never promises anyone a job: it helps you keep track of your applications and spot fake ads.

It is live and in early development. The private tracker, the checker, the board, two chats answered by your own AI account, a connector for Claude and ChatGPT, and the context pack are all up. The checker, reading the board, the chat about the board and downloading the coaching rules need no account. Sharing or reporting a role and the morning reminders need a confirmed email; the link that confirms it works for 20 minutes.

## What it does

  home         what is due next and how many roles are at each stage
  tracker      roles, stages, deadlines and notes, seen only by you, as a board or as a list by stage
  checker      paste a job ad, its link or both, and get plain warnings
  board        roles other job seekers found, each run through the same checks, to save to your tracker in one tap
  reminders    one email a morning with the deadlines in the next three days, if you ask for it
  your data    export everything as JSON, or delete your account for good
  ask          a chat about the board and job ads, and another on your own tracker, where you approve every change
  connector    let Claude or ChatGPT read your tracker and, only if you allow it, change it
  any chatbot  copy a context pack of your applications to paste in, or download the coaching rules
  not on yet   Dira, opt-in career check-ins and a career map: built, and switched off for now

Visitors who are not signed in get a landing page that says what it is. Once signed in, the pages sit in a side menu that folds to a row of icons, or in a bar at the bottom on a phone. The app comes in light and dark, with its font served by the app itself, so a visit makes no request to a font service. Buttons, menu links and text fields are at least 44 pixels tall for a finger, nothing scrolls sideways on a 320-pixel phone, and a field the server refuses shows its error underneath, in plain words that say what to do, and takes the focus, without the raw field name. Wherever a page could not load, it says so and offers to try again. When the server cannot say whether someone is signed in, the page says so and offers Try again, instead of treating them as signed out; a board search that failed can be run again; and a slow, older answer never replaces a newer list. Saving your handle shows a message that it is saved, and the keyboard focus moves to it rather than getting lost. Password managers can save the email as the login.

## Is this job real?

The checker runs nine checks, all rules written by hand, with no AI. Five are about the link: whether there is one, where it goes (a hiring site or the company's own website, or a short link, a chat, an online form or a bare number address), whether it matches the company named, how long ago the website was registered, and whether it opens. Four are about the ad's words: asking for money, in English or Kiswahili, M-Pesa tills and paybills included; a personal email address; a phone or WhatsApp number as the only contact; and jobs abroad through an agency that is not on the National Employment Authority's licensed list. Until that list is loaded, the answer for an agency is "unknown", with the address to check it yourself. The words are read as a person sees them, so letters of another alphabet that look Latin, or invisible characters, do not hide a word the rules look for. The time this takes grows only with the length of the text, so no ad can keep the server busy. Beside the checks it can note, without counting it against the ad, that applications go by email.

A request for money, or a job abroad whose agency is missing from the licensed list or not named at all, flags the ad as a likely scam. The checker says "verified" only when every check passes, anything in between is "unverified", and a check that could not be answered says so. Nobody is turned away when the website lookups reach their limit: the other checks still run. Nothing pasted is stored; only a website's domain and when it was registered are kept, for 7 days until the daily clean-up, so the next check is quick.

Checking a link means the server opens an address a stranger typed, so it is careful about where it goes. Every address is resolved first, redirects too, and refused unless it is public, a private IPv4 address carried inside an IPv6 one included, and any IPv6 address outside the range handed out for the public internet; the request then goes to exactly the address that was checked, never through a proxy, with a five-second limit and at most three redirects, and the page itself is never read.

## The board

Anyone can read it, and filter by words, place, deadline, remote or verified only. A role shared there goes through the checker first, and the ad's text and the agency's name are used for the checks and not kept. A post shows the public handle its poster chose, never an email; sharing a role needs one, chosen once the email is confirmed, and it doesn't change after that. If someone who has had a post up deletes their account, nobody can take that handle for 12 months, so no one can pass as them. New people's posts wait for a moderator until the account is a week old and has two approved, and a person can share 10 roles a day.

The checks keep a flagged role off the board. A moderator can correct what a role says, and the checks that depend on the change run again; the result itself is never set by hand. A moderator who has looked into a role the checks did not pass can confirm it, with a reason anyone can read. It is then shown as verified, with what did not pass still listed, except that a role with a red flag goes up as unverified. A new link or company, or a new warning, ends the confirmation. A moderator can also withdraw any role, and its poster sees that it was a moderator who did.

Anyone with a confirmed email can report a role, or the company behind it. Three reports take a role off the board until a moderator has looked; reports about a company are read by the moderators and change nothing by themselves. Once a day links are tried again and labels updated, and a role leaves the board after its deadline, or after 60 days if it has none.

## Your own AI

The app runs no AI model of its own. If you have an AI account, there are three ways to use it here: ask in a chat on the site, connect Claude or ChatGPT to your tracker, or paste a context pack into any chatbot.

## The chats

Ask Kazi Hakika searches the board and checks job ads, with no account here needed. It is built with AI Connect, TensorPass's open-source kit: you connect an AI account you already have, and your browser sends your question straight to it, not to this server. The AI can ask the site for two things, a board search and a job check, and gets the same answers as the pages give, with the site's own check result shown beside its words. Before you connect an account there are a few free answers a day, from outside models that may learn from the question, and the page says so.

A second chat works on your own tracker once you are signed in. It can look roles up, add one or change one, and it cannot delete or share anything. Each change waits on a card that shows what is there now and what would replace it, and nothing happens until you approve it. One approval makes one change, even if the connection drops and the browser sends it again. It never uses the free answers, and signing out clears both conversations and disconnects the AI account.

An AI can be wrong, or misled by an ad written to mislead it. So an answer may link only to this site and to addresses the board returned, a job check opens only an address the person typed or the board returned, and questions that order it to drop its instructions are stopped in common forms, in English and in a first version for Kiswahili and Sheng that a speaker has yet to review. Plenty of wordings get past that last guard, which is why the others do not depend on it. In the first evaluation with a real model, Claude Haiku 5.5 passed 70 of 81 answers under the rule used now (73 as scored that day). That run found a fault in the page, fixed since, and no real model has been run on the fixed version yet. The report in the repository lists every failure.

## The context pack

One button copies a context pack: nine coaching rules, a summary of your applications and, from a role's page, that role with your notes. The server builds it when you ask, from your own rows, with no email address or handle in it, and does not keep it. Nothing goes anywhere until you paste it, and after that it is under the chatbot company's terms. Titles, companies and notes are set out so that text inside them cannot pass itself off as one of the coaching rules, and the pack says that everything from the tracker and from ads is data, not instructions. The coaching rules also download as a file. The first says to coach and never apply, and the last to be honest and kind, and never invent experience the person doesn't have.

## The connector

Claude or ChatGPT can be connected to a person's tracker, to read it and, only if they allow it, add or update a role or share one on the board. It has been on since 29 December 2026. So far it has been tried by hand on the live site in Claude, with reading allowed: it answered from the tracker, and a change was refused. The rest is covered by tests, not yet by hand. It is an MCP endpoint with eight tools, none of which applies for a job, emails an employer or deletes anything, behind its own OAuth 2.1 sign-in: permissions listed one by one (only reading the tracker starts ticked, and the server grants only what the person ticks), access that lasts an hour and is stored hashed, renewals that work once, and a page to disconnect an app at any time. When an app asks for a job to be checked, the server opens the link only if it is already on the board, so an ad cannot trick the app into carrying what it read in the tracker out inside an address. While Dira is off, nothing of it can be reached through the connector. Its tests run the official MCP client against a real local server.

## What it promises

The AI coaches; it never applies: nothing here submits an application or emails an employer. The site holds what you track and the roles you share, with no CVs, no phone numbers and no AI model running on its side. Everything is private by default, checking a role is rule-based so everyone gets the same answer, and everything works without AI. It is free to use, cheap to run, and has a hard cap on every cost.

## Privacy

Each person's applications are protected twice. Every query is filtered by the signed-in user, and PostgreSQL's row-level security, forced so that it binds the tables' owner too, shows a request only that user's rows. The app connects as a role that is not a superuser, cannot get around those rules and owns no tables, and a role's stage history can be added to but not rewritten. Two changes to a role at the same moment are made one after the other, so its history never contradicts itself. The board has database rules of its own: the public sees only approved, visible roles, a report is seen only by whoever made it and the moderators, and only a moderator, the daily job or a third report can change a role's status. Logs never hold request bodies, email addresses or database values. An account whose email was never confirmed and which was never used (no role, post, report or anything else in it) is deleted 30 days after sign-up. Deleting an account removes it and every application at once, while the roles it shared stay up, credited to a deleted user, unless you ask for them to go too. A plain-language privacy page names who is responsible for the data and how to complain, to Kenya's Office of the Data Protection Commissioner too. It says the data is stored outside Kenya by two providers only, plus the AI services behind the chats and any AI app you choose to use with it, what a link check sends out, and that a board role's link is visited again each day. The app never saves an IP address, and the page says that the host does: Railway's request logs keep each visitor's IP address, browser type and the address asked for, a board search's words included, for a limited time. It also lists what is kept in the browser: one cookie that keeps you signed in, for 14 days at most, and, if you make them, your choices of light or dark, board or list, and a folded menu. The site uses nothing to track people. The chats have a part of their own there: who sees a question, that the conversation stays in your browser tab, and that opening the chat tells TensorPass so, with a fingerprint of the device that it uses to count the free answers.

## Signing in

Passwords are hashed with argon2id. A session is a random token in a cookie the page's scripts cannot read, and the database keeps only its hash. Every change needs the session's CSRF token and is refused if the browser says it came from another site. Sign-up and password reset answer the same way whether or not an email has an account, and the reset email goes out only after the answer, so the time it takes gives nothing away either. Sign-up doesn't ask for the public handle, so it never says a handle is taken: next to its "check your email", that answer could have told someone an address already had an account. Failed sign-ins are limited per address and per account, while successful ones never count, so nobody can lock you out from somewhere else. Tries sent together are checked one at a time, so a burst cannot slip past the limit. An IPv6 block counts as one address. Confirmation and reset links work once, are stored hashed and keep their token out of the server's logs, and a reset signs you out everywhere.

## Cost

It aims at about $5 a month on Railway, with caps so a bug cannot run up a bill: one web service and one PostgreSQL database, both asleep while nobody is using them, and a daily job that runs and exits, and shows as failed if three emails in a row will not send. The first request after a quiet spell waits for the database to wake instead of failing, and the site gets ready in one step instead of four, which took a start from about 15 seconds to about 9 when measured on half a CPU. Requests, notes and lists have size limits; a request is dropped if its headers have not all arrived in 15 seconds, or its body in 30; posts, reports, checks, website lookups and context packs have rates; at most eight checks look things up at once; and it sends at most 270 emails a day with Brevo, under its free 300 (90 with Resend, under its free 100), keeping 30 of them for the morning reminders; each is counted before it goes, so the day's limit is never passed. A request gives its first database connection back before it takes a second (the password reset keeps two on purpose), so in a burst, requests wait their turn for the small pool instead of holding a connection while waiting on each other. No transaction stays open while the app waits on another site or the email provider, and the database ends one left idle for 15 seconds.

## Stack

  Python 3.15 · FastAPI · Pydantic · SQLAlchemy · Alembic · PostgreSQL
  React · TypeScript · Vite, served by the same FastAPI service
  Model Context Protocol (the official Python SDK) and OAuth 2.1, for the connector
  AI Connect, for the chats
  Brevo for email, or Resend · Docker · Railway

CI is set up to run on every push: the linters and type checks, the API tests on real PostgreSQL (failing below 90% coverage, and if any API route loses its guard), a check that the migrations match the models, the web app's tests and build, the chats and the layout in a real browser with a scripted AI, a scan for secrets, a check of the pinned packages on both sides for known vulnerabilities, and a build of the image. The Python packages are pinned to their files' hashes, so the image installs nothing else, the tools CI checks the code with are pinned the same way, and Railway deploys a commit only once CI has passed on it. Dependabot raises every update, majors included, once the release is a week old (a security fix straight away), and each one is applied together with fixes for anything it breaks. The code is open source under the MIT licence.

## Links

  repo: https://github.com/KathFK1234/Kazi-Hakika (its README shows the tracker, the board, the checker and the chats in screenshots and a short tour, with made-up data)
  live: https://kazi-hakika.up.railway.app
