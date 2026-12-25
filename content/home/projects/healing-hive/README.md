# Healing Hive — mental-health support for young people in Kenya (MindConnect, v2)

Therapy, peer counselling, an AI companion, and bite-sized mental-health education for Kenyans aged 18 to 35. The tagline is "St;ll Here", after the semicolon movement: the story is not over yet. On its pages, screen readers say it as "Still Here"; the tab title and link previews still read "St;ll Here".

## How it got here

  2025-06 to 2025-09   MindConnect, v1. A team of four built the skeleton: accounts and roles, sessions, events, nuggets, reminders, and the first screens. I covered the psychology side for the team, was a backend engineer, and built the chatbot interface.
  2026-10-06           I decided to keep building it. Healing Hive is v2, in my own repository, on my own time.

v1 answered "can this exist?". v2 asks the harder question: what does a person in distress need this to get right every time?

## What v2 is

  accounts          sign up, sign in, profile, password reset by email; nobody can give themselves a role; with email set up, sign-up confirms the address by email and answers the same, and as quickly, whether or not it already has an account
  your data         a privacy notice that people agree to when they sign up (and once more when it changes), and the API keeps no moods, journal entries, chats or sessions until they have, whatever sends them; a crisis message is still answered with the help contacts before agreeing, with nothing kept; Download my data gives a file of everything kept about the person, and Delete my account removes it at once, cancels upcoming sessions and tells the other people; a session the other side completed, declined or cancelled at that same moment is left as it was
  professionals     therapists and peer counsellors sign up on their own form and upload a certificate that only they and admins can download; an admin cannot approve them without it, and only then do they appear in the directory
  booking           weekly hours become open slots, minus anything already in a connected Google Calendar; a slot can be held by one person only, and a request can be confirmed only by the professional, and only while its time is still ahead; since a waiting request holds its time, one person can have 3 waiting with a professional and 10 in all
  sessions          each confirmed session gets a meeting link (Google Meet, the professional's own link, or a private Jitsi room), and both sides are emailed
  ratings           only the client of a completed session can rate it, once; reviews are public without names, for as long as the professional is in the directory
  institutions      a clinic or organisation with counsellors on staff invites verified professionals, who must accept, and sees sessions, ratings and value only for those who accepted, never client names
  check-ins         a 1 to 5 mood score with an optional note, private to the person
  journal           private entries, all of them readable back a page at a time; no admin route reaches them
  shared computers  nothing a signed-in person sees is kept in the browser's cache, so a cyber café's computer does not hold their journal or chats after they sign out
  nuggets           short mental-health education; professionals submit, an admin publishes
  events            wellness events with limited places, without showing who else is going; hosts can edit theirs, and everyone registered is emailed if one moves or is deleted
  AI companion      a listener on Claude with stated limits, and a crisis reply that never depends on the AI being up
  intake notes      built but switched off, and not live. Once switched on, it would let a person's own AI assistant draft a self-reported note over MCP, in the person's own words, which the person reviews and may share with one verified therapist for one booking. It stays off until a lawyer and a clinician approve it
  crisis contacts   Kenyan helplines checked against each organisation's own details, the ones that answer at any hour first, kept in the web app so they work when the server does not

## The web app

Twenty-six pages on top of that API, in four groups:

  anyone             landing, help, the privacy notice, the support directory and each professional's profile, nuggets, events, sign-up for professionals, confirming an email, password reset
  signed in          home, check-ins, journal, AI companion, my sessions, reminders, settings, apply as a professional
  by role            My practice for professionals, a preview with a "Getting verified" checklist until they are approved, then with Google Calendar and every completed session's notes, a page at a time; the institution dashboard; the admin page for applications, institutions and nuggets, with a search of everyone who has signed up
  each account       its own home and a short menu grouped for what that kind of person came to do

A "Get help now" button sits in the top bar of every page, signed in or not and at every screen width, so on a phone the helplines, with the hours each line answers, are one tap away rather than inside the menu. Light and dark themes share one set of colour tokens, and each page loads on first visit, so a slow connection only pays for the screen it opens. Pages fit a 320-pixel phone and stay usable with text at 200%, where long words and links wrap instead of pushing the page sideways. The public header stays on one row down to 294 pixels by showing only the logo mark on small phones, which is why the landing page's opening line names Healing Hive, and with large text or a phone held sideways it scrolls away with the page instead of staying fixed over it; Register and Publish show when they are working and cannot be sent twice, and forms say what to fix instead of showing raw validation messages. The mood and star pickers work with the arrow keys, as a screen reader says they do. A session's Join button appears when it is time, without a reload. When something fails, the app says what: the server not responding, the server not found, the device offline, or a page that could not download, which keeps the crisis numbers on screen. When the server's host is down, a calm banner says so: nothing the person did, their information is safe, a link to the host's status page and Try again. It clears by itself once the server answers, and pages that do not need the server keep working. When only a refresh fails, what has loaded stays on screen, a half-filled form included, with a note and Try again. When someone else signs in in another tab, an open page follows, so nobody sees one person's pages while saving to another's account; and where the browser blocks storage, a sign-in lasts until the page is reloaded. Someone signed in whose account cannot load gets a "temporarily unavailable" page with the crisis numbers. Connecting Google Calendar says why it did not connect: cancelled, not set up, a link that expired, not approved, refused by Google, or not saved; and only the signed-in professional who started connecting can finish it, so a link sent to someone else cannot attach that person's calendar.

Locally, `npm install` and `npm run dev` start a database, the API and the web app together, with sample accounts so every page has something in it. Email, Google Calendar and the AI companion switch on when their settings are filled in, and the app still works without them. Every push runs the API tests (against the MongoDB version production runs), the web app's tests and the lint over both the web app and the server, and the repository is set up to publish the web app on GitHub Pages and the API on Railway, where a deploy that fails its build, its seed or its health check never replaces the one that is running, and the health check says which commit is live. Railway restarts the API up to ten times after a crash, and gives the old one 75 seconds to finish what it is doing when a new deploy replaces it, long enough for a companion reply and for the emails still on their way. A deploy that finds the database asleep keeps trying for 45 seconds. The API and its database sleep after ten minutes without a visitor, so they hold no memory and use no CPU while nobody is using them, and wake on the next request, which waits about five seconds; the help page and its crisis numbers are part of the web app and never wait.

## Stack

  Node.js · Express · MongoDB (Mongoose) · Zod · JWT · Brevo and Nodemailer
  React · Vite · Tailwind CSS 4
  Claude API · Google Calendar and Meet

## Read next

  what-changed.md   what v2 does differently from v1, why, and what is not built yet
  safety.md         the decisions a mental-health product cannot get wrong
  CHANGELOG.md      the latest work, written from the repository itself
  ../mindconnect/   v1, and the product thinking both versions rest on
