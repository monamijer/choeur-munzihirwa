# Version 2 requirements

Source: the owner's brief of 26 December 2026. Order inside a batch is free; batch order is the proposal.
Rules from `CLAUDE.md` apply to everything below (English code, i18n keys, FC integers, tests per role, human review for auth, cash, minors, permissions, migrations).

Design decision (owner): keep the wine and gold identity, five tabs, plain wording, no technical words in the interface.

## Batch A: fixes (in progress)
- [x] Android stuck on an old screen; computer needs repeated reloads. Pages now come from the network first, the saved copy is only the offline fallback.
- [x] Replace "server reachable / unreachable" with "No connection" and "Connection restored".
- [x] Login: remove the "not my phone" checkbox, one round arrow button, small language links at the foot.
- [x] Account creation: confirm the PIN.
- [x] Five tabs: Home, Songs, Attendance (named "Présences"), Cash, Me. Attendance shows only for roles that take it.
- [x] No export button on an empty attendance list.

## Batch B: accounts and profile
- Registration asks for voice part and the other fields defined in the design; the admin validates the voice when approving.
- Everyone edits their own profile: birth date, birthplace, sex (female or male, required), parents, a public bio, birth year.
- Each field is public or private, except the birth date, which is always public.
- Birthdays appear in notifications and in the header.
- Admin can suspend an account.
- Profile page shows the person's login history (reference: the admin profile screenshot).

## Batch C: cash and payments
- A member submits a contribution for validation and chooses which treasurer (staff member with the treasurer role) validates it.
- The treasurer validates or rejects. Every step is written to the activity log.
- Real-time alerts and notifications for payments and balances.
- Printable payment sheet per member.
- Exportable PDF reports: cash and events.

## Batch D: alb taking (core of choir life)
- Each profile shows the date the member took the alb, plus the history of alb takings and of presidents.

## Batch E: administration
- Dashboard.
- Settings: user accounts, login journal, activity journal (who did what and when), system information.
- Choir management, members, archive, trash, backup, about us, privacy policy.

## Batch F: home and songs
- Home: psalm of the day, readings, liturgical colour, the Bible. Look for a free, redistributable source (npm package or open API) and check its licence first.
- Songs tab filled by a dependency that collects videos from Christian platforms and YouTube, and downloads scores that are free of rights. Licence check is mandatory.

## Batch G: delivery
- PDF user guide with screenshots, once the batches above are done.

## Later (note for future contributors)
- Writing directly inside the app.
- Templates for recommendation letters and other requests.

## Open questions
- Exact list of fields validated by the admin besides the voice.
- Which free source gives the daily psalm and readings in French, English and Swahili.
- Where the activity journal is stored and how long it is kept (minors' data).
