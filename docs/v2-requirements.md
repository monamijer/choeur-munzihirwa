# Version 2 requirements

Source: the owner's brief of 26 December 2026. Order inside a batch is free; batch order is the proposal.
Rules from `CLAUDE.md` apply to everything below (English code, i18n keys, FC integers, tests per role, human review for auth, cash, minors, permissions, migrations).

Design decision (owner): keep the wine and gold identity, five tabs, plain wording, no technical words in the interface.

Ticked means built and merged or pending review, not tested on real phones.

## Batch A: fixes (done)
- [x] Android stuck on an old screen; computer needs repeated reloads. Pages now come from the network first, the saved copy is only the offline fallback.
- [x] Replace "server reachable / unreachable" with "No connection" and "Connection restored".
- [x] Login: remove the "not my phone" checkbox, one round arrow button, small language links at the foot.
- [x] Account creation: confirm the PIN.
- [x] Five tabs: Home, Songs, Attendance (named "Présences"), Cash, Me. Attendance shows only for roles that take it.
- [x] No export button on an empty attendance list (the presence Excel button was later removed entirely).

## Batch B: accounts and profile
- [x] Registration asks for voice part and the other fields defined in the design; the admin validates the voice when approving.
- [x] Everyone edits their own profile: birth date, birthplace, sex (female or male, required), parents, a public bio, birth year.
- [x] Each field is public or private, except the birth date, which is always public.
- [ ] Birthdays appear in notifications and in the header. (open: shown only in the choir directory)
- [x] Admin can suspend an account.
- [x] Profile page shows the person's login history (reference: the admin profile screenshot).

## Batch C: cash and payments
- [x] A member submits a contribution for validation and chooses which treasurer (staff member with the treasurer role) validates it.
- [x] The treasurer validates or rejects. Every step is written to the activity log. (logged; no screen to read the log yet)
- [x] Alerts for payments in the bell: the Administrator and the treasurers hear about money in and out; the bell refreshes when the app comes back to the screen. (no true push: the phone must have the app open)
- [x] Printable payment sheet per member.
- [ ] Exportable PDF reports: cash and events. (cash done, events open)

## Batch D: alb taking (core of choir life)
- [x] Each profile shows the date the member took the alb, plus the history of alb takings and of presidents. (staff enter the date; "Histoire du chœur" in Me lists ceremonies and presidents; only the administrator edits presidents)

## Batch E: administration
- [x] Dashboard (Administrator only: accounts, members, minors, payments waiting, balance, refused sign-ins and actions in the last 24 hours).
- [x] Settings: user accounts, login journal, activity journal (who did what and when), system information. (Administration screen in the three-dots menu)
- [x] Choir management, members, archive, trash, backup, about us, privacy policy. (archive of former members and a 30-day trash for announcements and songs inside Administration)

## Batch F: home and songs
- [ ] Home: psalm of the day, readings, liturgical colour, the Bible. Look for a free, redistributable source (npm package or open API) and check its licence first. (done: season, liturgical colour computed offline, link to the AELF readings of the day, by owner decision since the AELF texts are all rights reserved; open: the Bible, public-domain translations only)
- [ ] Songs tab filled by a dependency that collects videos from Christian platforms and YouTube, and downloads scores that are free of rights. Licence check is mandatory. (links and licensed score links added by hand, by owner decision; automatic score download dropped: licences are per score)

## Batch G: delivery
- [ ] PDF user guide with screenshots, once the batches above are done.

## Batch H: feel of the app (28 December evening)
- [x] Me screen simple, like a messaging app.
- [x] No connection banner: visited pages open from a saved copy (cash included); the rest shows a turning ring.
- [x] Songs as full-width video cards with picture and description.
- [x] Presence list and roll call as tables, one line per person, date fixed while scrolling.
- [x] No pinch or keyboard zoom for now.
- [x] Phone back button stays in the app; reload keeps the open tab.
- [x] Bulk alb ceremony by the Administrator or the President role.
- [x] Parent role (read-only committee seat with the full cash and attendance reports) and a redesigned Administration dashboard.
- [x] Attendance report by period: this month, this year so far, or a whole earlier year (from 2027).
- [x] Choir history editable: president terms and ceremonies, with a log of every change.

## Later (note for future contributors)
- Writing directly inside the app.
- Templates for recommendation letters and other requests.

## Open questions
- Exact list of fields validated by the admin besides the voice.
- Which free source gives the daily psalm and readings in French, English and Swahili.
- Where the activity journal is stored and how long it is kept (minors' data).
