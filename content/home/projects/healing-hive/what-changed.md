# What changed — from MindConnect v1 to Healing Hive v2

v1 was a skeleton built by a team learning the problem. v2 keeps its features and its purpose, and rebuilds the parts a real person would lean on.

## Trust

  roles            v1 carried the role inside the sign-in token. v2 reads it from the database on every request, so approving or removing a professional takes effect at once.
  becoming a pro   v2 has one way in: apply, and an admin approves. Therapists must give a licence number, and therapists and peer counsellors must upload a certificate (a PDF or photo, checked by its contents, at most 10 uploads an hour) before they can be approved. Only they and admins can download it.
  sign-in          a wrong password and an unknown email get the same answer in the same time, so the form cannot be used to find out who has an account. Repeated failed attempts are slowed down; successful ones are not counted, because a campus or a mobile network can put many people behind one address.
  passwords        never returned by the API, and not read from the database unless a query asks for them. Changing or resetting one signs out every other device and cancels pending reset links, and asking for a reset answers before its link is saved or emailed, so its speed does not show who has an account.
  sign-up          with email set up, the form answers "Check your email" whether or not the address already has an account, so it cannot be used to find out who is signed up either. A new address gets a link that asks for the password chosen at sign-up, so someone using another person's email cannot set their password; an address that already has an account is told so and offered sign-in and reset. One connection can only create so many accounts.
  request limits   every address is limited across the API, 600 requests a minute with 120 of them writes, on top of tighter limits on sign-in, resets, certificates and chat. Health and the crisis contacts stay outside.
  responses        internal fields stay out of what the API sends, and meeting and event links must be http or https.
  web app          served with a Content-Security-Policy.
  secrets          settings are checked when the server starts. A missing or weak one stops it there, not on some later request.

## Booking

  availability     a professional's weekly hours become a list of open slots, in East Africa Time, two weeks ahead.
  double booking   the database refuses a second booking for the same slot. Two people tapping at the same moment: exactly one succeeds.
  waiting          a request holds its time until it is answered, so one person can have 3 waiting with the same professional and 10 in all. Requests sent together are handled one at a time, so they cannot slip past that limit.
  who sees what    only the two people in a session can see or change it. A professional's private notes are never sent to the client.
  answering        only the professional can confirm or complete a session; a client who tries is told who can. A request from someone who has since deleted their account can only be declined.
  price            saved at the time of booking, so a later rate change does not rewrite history.
  meeting          a confirmed session gets a link: Google Meet when the professional has connected their calendar, otherwise their own link, otherwise a private Jitsi room. Both people are emailed when a session is requested, confirmed or cancelled.
  ratings          only the client of a completed session can rate it, and only once. Reviews are shown without names, and only while the professional is in the directory.
  cancelling       a client can cancel up to the moment a session starts. A professional removed from the directory has every upcoming session cancelled, and one under way ended, and each client is told; the professional is told plainly too. The answer to a cancel leaves out the professional's meeting room.
  events           a new event cannot start in the past or be moved there, and stays under Upcoming until it has ended. Hosts can edit their events, even one under way, and people going are emailed if the time moves. Deleting one emails everyone registered, and its host when an admin removes it. Whoever is registered once the change is saved gets the email, so someone who joins at that very moment is told too.

## Care

  AI companion     v1 had the code for an AI chat, not yet connected. v2 connects it to Claude, tells it what it is not (a therapist, a doctor, a human), and lets a person wipe the conversation.
  crisis           a message that sounds like crisis always gets help contacts back, in English or Swahili, whether or not the AI answers, declines or times out, even past the chat limit, and even before the privacy notice is agreed, when nothing is kept or sent to the AI. Every number was checked against its organisation's own details, and the lines that answer at any hour come first, with their hours shown.
  check-ins        new in v2: a mood score short enough to finish when tired.
  privacy          journals, check-ins and AI conversations belong to their owner. The admin dashboard gets counts, nothing else, and so does an institution about the professionals who accepted its invitation. Signed-in answers are never kept in the browser's cache, so a shared computer does not hold them after sign-out, and when another person signs in in one tab, an answer still on its way for the first is dropped in the others. A privacy notice says what is kept, where (Railway in the Netherlands), which services outside Kenya receive what, and for how long; people agree to it when they sign up, and older accounts are asked once; the API itself refuses health records until they have, so an old copy of the app cannot get around it. Download my data gives everything kept about a person as one file, and Delete my account removes it at once: upcoming sessions are cancelled and the other people emailed, while past sessions stay in the other person's history without them. A companion reply still being written at that moment is not saved.

## Engineering

  structure        one folder per feature (auth, sessions, journal ...) with a versioned API, where v1 had one folder per file type.
  validation       every request is checked before it reaches a handler, and errors come back in one shape. A request the server cannot read is the sender's error (400 or 415), not the server's, and a web address that cannot be decoded gets a 404.
  editing          emptying a box removes what was there: a rating's public comment, a journal entry's title, a professional's years of experience.
  tests            146 API tests against an in-memory database running the MongoDB version production runs, each named for the promise it keeps, one of them pinning every security header the API sends, and 22 web app tests for telling an outage from an ordinary error, checking a certificate file before it is sent, moving through the pickers with the arrow keys, keeping each person's session apart from the next one's, and checking that a style passed to a shared component replaces the component's own.
  deploys          Railway restarts a crashed API up to ten times, and a replaced one gets 75 seconds to finish the requests in progress and the emails still being sent. When it starts, it keeps trying a database that is still waking for 45 seconds, but reports a wrong password at once. A database index that fails to build is logged, and pointed at duplicate data only when that is the cause. The API starts as node itself, with no npm process left running beside it, and with a 512 MB heap limit: big enough that a burst of large requests does not crash it, while the API itself uses about 150 MB on an ordinary day. It keeps at most ten database connections and closes idle ones after a minute, where the driver's default kept a burst's connections open for good. Tests fail if a start command or the connection limits drift.
  outages          losing the database counts as an outage, and the web app stops waiting on a silent server after 30 seconds, longer for the companion and files, so the calm notice shows instead of a page that hangs.
  email            sent through Brevo's API when its key is set, because Railway blocks SMTP on its Free, Trial and Hobby plans; SMTP stays as the fallback, and a silent mail server is dropped after 10 seconds. A mail server's refusal repeats the address, so the log keeps only its code.
  local setup      `npm run dev` starts a database, the API and the web app together, and fills them with sample accounts for every kind of person. Email, Google Calendar and the AI companion are optional, and the app works without them.

## The web app

  v1               a landing page, a dashboard, and a chatbot screen.
  v2               twenty-six pages covering every feature above, for four kinds of people: someone looking for support, a professional running their practice, an institution with professionals on its team, and an admin reviewing applications and content. Each has its own home and a short menu.
  get help now     a button in the top bar of every page, signed in or not and at every screen width, phones included.
  themes           light and dark, from one set of colour tokens.
  phones           every page fits a 320-pixel screen and stays usable with text at 200%: button labels wrap, and long words and links break instead of pushing the page sideways. The public header keeps to one row down to 294 pixels (only the logo mark on small phones, so the landing page names Healing Hive in its opening line), and with large text it scrolls away instead of covering the screen.
  screen readers   moving to a new page reads out its title, because nothing else on the screen announces it, and every page, the not-found one included, has its main content marked as such. The mood and star pickers are announced as radio buttons, and the arrow keys, Home and End work in them as they do in the browser's own.
  link previews    a shared link shows a generic card, so nothing personal can appear in one, and public pages answer 200 at their own address.

## Not built yet

  payments         sessions record a price and a payment status; nothing is charged yet (M-Pesa and card).
  reminders        saved and shown in the app; sending them by SMS or email comes later.
  calls            sessions happen on Google Meet, the professional's own link, or Jitsi; there is no built-in call room.
  email changes    changing an email address.
  intake notes     built but switched off, and not live. Once switched on, a person's own AI assistant would draft a self-reported note over MCP, for the person to review and share with one verified therapist for one booking. It stays off until a lawyer and a clinician approve it.
  legal check      the privacy notice still has to name who runs Healing Hive and a contact for privacy questions, and needs a lawyer's check, including whether registration with Kenya's Data Protection Commissioner applies and what applies to people under 18. Kenya's Data Protection Act 2019 covers this kind of health-related data, and it is stored outside Kenya: Railway has no region in Africa, and Anthropic, Brevo and Google receive personal data once they are switched on.

Before real people use it: the legal check above, the AI companion's instructions reviewed by a qualified clinician, Google's verification so every professional can connect a calendar, database backups with a restore tried once, and the crisis numbers checked again before each release.
