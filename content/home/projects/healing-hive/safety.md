# Safety — the decisions a mental-health product cannot get wrong

Most software can fail politely. This one has a few moments where it cannot fail at all. These are the rules v2 is built around.

1. Help never depends on a third party being up.
   If a message sounds like crisis and the AI provider is slow, down, switched off, or declines to answer, the person still gets a caring reply and the helplines. The AI gets one short try, so a hanging provider cannot hold them back, and a crisis message past the chat limit, or sent before the person has agreed to the privacy notice, still gets the reply. The crisis contacts also live inside the web app, so the help page works when the server does not, and a test fails if the two copies ever differ. When the server's host is down, the app says so calmly and the crisis numbers stay on screen: on the help page, or, for someone signed in whose account cannot load, on the page saying the app is unavailable.
   The lines that answer at any hour come first, and every line shows its hours. A number that only answers on weekdays is no help at two in the morning.

2. Screen broadly.
   The first check for crisis language is deliberately wide, in English and Swahili, slang included, and it copes with a phone's curly apostrophe. Tests keep everyday sentences out of it. Showing helplines to someone who did not need them costs little. Missing someone who did is the cost that matters. Picking the lowest mood at a check-in brings a gentle line with links to help; nothing is recorded or sent because of it.

3. Say what the AI is not.
   Not a therapist, not a doctor, not a human. It never diagnoses or advises on medication, and it points to a person when a person is needed.

4. Private means no one else can open it in the app.
   Admins see counts. An institution sees session numbers only for professionals who accepted its invitation, never a client's name or notes. There is no route into anyone's journal, check-ins, or AI conversation, for staff either, and a person can clear their conversation whenever they like. These are stored unencrypted, so the app promises only this and not "only you can read it".

5. A professional is someone we checked.
   Nobody appears in the directory until an admin has approved their application, and a therapist or peer counsellor cannot be approved without a certificate on file. Until then their practice page is a preview where nothing involving clients works. Removing someone cancels their upcoming sessions and tells each client, and a deleted event emails everyone registered for it, so nobody waits for something that will not happen.

The helpline numbers are re-checked before every release. A wrong number is worse than none.

See also: ../mindconnect/product/care-checkpoints.md
