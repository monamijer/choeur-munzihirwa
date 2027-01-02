# Handoff: where the work stands

Read this first. Every pull request that changes behaviour updates it.

**Last updated:** 29 December 2026. Pull requests up to #30 are merged; the ceremony work and the administration screens below are open. Tag `v1.0.0` exists but predates
the redesign; the next release is `v1.1.0`, after birthdays, song search and a test on real phones.

## Done in the interface
| Area | State |
|---|---|
| Home | Split hero with drawn lancets, liturgy, next activity, song of the day, announcements (local archive), dues |
| Songs | Banner, season filters, search; full-width video cards as on YouTube (picture, title, short description) |
| Attendance | Roll call and presence list are tables: one line per person, date and column letters stay under the app bar |
| Cash | Treasurer and member screens in the shared layout |
| Me | A plain row (picture, name, role) and grouped list rows, as in a messaging app; no figures, no titles |
| Administration | Administrator only, in the three-dots menu: figures, activity journal, sign-in journal, system information, archive of former members, trash, shortcuts to accounts and pending accounts |
| App bar | Back chevron on sub-screens, bell listing the latest announcements with an unread badge |

## Next task
0. Test the alb ceremony and Administration screens on a real phone with a few real-looking names (fictitious data only).
1. Test on a real Android phone and an iPhone, against the real backend, including an offline roll call.

Then, in any order:
- Screens not redesigned yet: pending accounts, roles, members, backup, second factor, and the edit forms.
- The bell also lists announcements archived on Home.
- The Excel downloads of the cash reports are still there; the owner only asked to remove the presence one.
- Birthdays in the header notifications (they show on Home).
- The verse on Home rotates through four fixed verses. The psalm of the day opens on the AELF site (see "Liturgy on Home").
- The Bible (batch F, second part): see "Liturgy on Home" for the licence rule.
- Scores that are free of rights (batch F), with a licence check for each source.
- A choir photo can replace the Home drawing as `web/public/home.jpg`, only with consent from
  everyone pictured (guardians for minors): the repository is public.

## Feel of the app (owner request, 28 December evening)
- **No connection messages.** The banner "no connection, the app stays usable" is gone. `web/src/core/api.js` now
  keeps a copy of every successful GET (`copy:<user>:<path>`, cleared at sign-out) and uses it when the network is
  slow (2.5 s) or missing, so every page already visited opens at once, the cash screen included.
  A page never visited and without network shows a thin turning ring (`ui/loader.js`, after 300 ms), retries every 3 s
  and when the phone comes back, and fills in by itself. A write while the phone says it is offline waits for the
  network with the same ring (it is never sent twice).
- **Rules for code:** call `tab(...)` first in a screen (it clears the view and marks the old screen as left, so a late
  answer never repaints it). Background calls (badges, refreshes, the outbox) pass `{ quiet: true }`: no ring, no waiting.
  Do not show "offline" texts; use `t.tryAgain` only for a failed write.
- **Songs** are video cards. Pictures load from `i.ytimg.com` when the list opens (CSP `img-src` allows it; the
  privacy text says so; owner to review). Offline or blocked, a dark panel with a play mark stays.
- **Attendance** is a table (`.sheet`, `.list-table`). Column letters come from `markShort_*` (fr P R A E, en P L A E,
  sw Y A H R: native speaker to review). The head is sticky at `top: calc(56px + safe area)`: change it if the app bar height changes.
- **No zoom for now (owner decision).** Viewport `maximum-scale=1, user-scalable=no`, `touch-action: manipulation`,
  and `ui/nozoom.js` (Ctrl+wheel, Ctrl +/-/0, iOS gestures). Browser menu zoom cannot be blocked. Blocking zoom hurts
  readers with low vision (WCAG 1.4.4): revisit before a public release by deleting `nozoom.js`, the CSS note and the viewport limits.

## Liturgy on Home (batch F, first part)
- Owner decision (30 December): the app does not copy the texts of the Mass.
- Colour of the day is computed on the phone in `web/src/ui/liturgy.js` (`colour()`): seasons, Holy Week, Pentecost, Trinity, Corpus Christi, Sacred Heart, Christ the King and the main fixed feasts. Memorials of saints are not included, so a weekday can differ; the AELF page is the reference.
- Psalm and readings: one link, `readingsUrl()`, to `aelf.org/<date>/afrique/messe`, opened in a new tab. Texts stay on the AELF site.
- Why: the AELF texts are published "© AELF, all rights reserved", and the terms of its API could not be read. The repository is public. To show the texts inside the app, get written permission from AELF first.
- Bible (not done): only translations in the public domain, one source checked per language before any data is added. Candidates, unchecked as data sources: Crampon 1923 (French), World English Bible (English). Swahili has no verified free source yet. Plan the data per book, loaded on demand and kept offline.

## Administration (batch E, first part)
- New Django app `administration` with no model and no migration. Right `admin.read`, held by the Administrator only.
- Routes under `api/v1/admin/`: `dashboard`, `activity` (filter `action`, cursor `before`, 50 per page), `sign-ins` (filter `result`, `refused` groups every refusal), `system`.
- `system` returns only what an administrator can act on: database size, server time, time zone and counts (the screen adds the app version). By owner decision it shows no language, framework or dependency version and no setting that holds a secret.
- Screen: `web/src/features/administration.js`, opened from the three-dots menu. Journals are tables with a filter and a "Show more" button.
- Menu rule: the Administrator sees "Administration" instead of "Pending accounts" and "Members and roles" (both are inside it); other approvers keep those two entries.
- Settings holds appearance, language and application rows only. Privacy, licence, choir history and the YouTube notices live in About, and About has no link back to Settings.
- Action names are labelled by `action_<name>` keys in the three locale files; an unknown action shows its raw name.
- Human review needed: right `admin.read`, the four routes. Swahili labels are mine and need a native reader.
- Open question: where the activity journal is kept long term and for how long, because it names minors. The server time zone is UTC, as the database; screens show Africa/Lubumbashi.
- Trash (batch E, second part): deleting an announcement or a song sets `deleted_at` instead of erasing the row (migrations `announcements.0003`, `songs.0005`, nullable, no data change). Code that lists them must use the `live` manager; `objects` still returns every row. The Administrator reads `GET admin/trash` (`admin.read`) and restores with `POST admin/trash/<announcement|song>/<id>/restore` (`trash.write`). Items are erased for good after 30 days, when the trash is opened; the count goes to the journal as `trash.purged`, and a restore as `trash.restored`.
- Archive: no new field. A former member is a member with status `former`; the Archive screen lists them and "Restore" sets the status back to `active` through the existing member update (logged as `member.updated`).
- Human review needed: the two migrations, the right `trash.write`, the purge after 30 days.
- Not done in batch E: real-time payment alerts. Members, payments and rehearsals are never deleted, by design, so they have no trash.

## Navigation (owner request, 28 December night)
- The phone's back button goes up one level inside the app: sub-screen, then Home, then it leaves. `ui/nav.js` keeps two
  history entries (a guard and the app) and `goUp()` in `auth.js` presses the screen's own "Back" link.
  Every sub-screen therefore needs `button(t.back, parent, "link")` (it already did, for the app bar chevron).
- A reload returns to the tab that was open (`#songs`, `#me`, ...), not to Home. A sub-screen reopens as its tab:
  screens hold their parent as a function, so they cannot be rebuilt from the address alone.
- Checked in headless Chromium only (Back from a song, from Choir history, from Home; reload on Songs and in Choir history).
  Not yet checked: Android Chrome, the installed app, iPhone Safari (no back button there, only the swipe).

## Alb ceremonies and president terms (owner request)
- New role **President** (`alb.write`, plus read and attendance read). The Administrator also has `alb.write`.
- Record a ceremony (Choir history, button "Record an alb ceremony"): one date, a searchable checklist of members who have
  no alb date, "select all". All or nothing; a member who already has another date, a date before a birth date or in
  the future refuses the whole ceremony and the screen names the members concerned. `POST /api/v1/alb`.
- Correct a ceremony (Administrator and President): open it, move its date (`PATCH /api/v1/alb/<day>`, moves everyone) or remove
  one member (`DELETE /api/v1/alb/<day>/members/<id>`, a first tap arms the button, a second confirms). Staff see every
  member of a ceremony; other people see only those who chose to show their alb date.
- Correct a president term (Administrator only): `PATCH /api/v1/presidents/<id>`, same checks as adding. Terms are corrected
  or closed, never deleted.
- Log: `alb.set` (one per member), `alb.ceremony`, `alb.moved` (old>new:count), `alb.removed`, `presidency.changed`
  (one row per changed field, old>new, cut at 80 characters). Human review needed: rights `alb.write`, the role list, these endpoints.
- Members have UUID primary keys: ids travel as strings. Swahili strings are mine and need a native speaker.

## Requirements
Item by item in `v2-requirements.md`.

## Owner decisions not yet in the requirements
- Songs: YouTube **links** organised by liturgical season, opened or embedded on tap. Videos are never stored.
- Scores: links with a licence are in; automatic download is dropped on purpose (see "Scores"). Check each licence by hand.
- Deploy only for a release, by running the `Deploy web` workflow by hand.
- No Excel download on the presence list.

## Before real data is used
- Written guardian consent for minors.
- Legal advice on hosting personal data outside the DRC.
- A native speaker reviews `web/src/locales/sw.json`.
- A backup restored once.

## How to work here
1. Branch from an up-to-date `main`, one topic per pull request.
2. Follow `CLAUDE.md`; run `pytest` in `api/` and `npm test && npm run build` in `web/`.
3. Update this file and `ui-review.md` before opening the pull request.
4. Push every commit before merging (`gh pr merge` leaves later commits behind).

## Last verification
`npm test` 5 passed, build succeeded. The feel pass was checked in headless Chromium (360 px) against a local
backend with 25 members: tables, sticky date, a visited page offline, an unvisited page offline (ring, no text),
return of the network, zoom blocked. Not checked: YouTube pictures (the host is blocked in the test sandbox),
real phones, Safari, Firefox, dark theme of the new tables. `pytest` was not rerun: no backend change.

## Batch D, for the reviewer
- Human review needed: migration `members/0005` (alb date, `Presidency`), the right `presidents.write` (Administrator only) and
  the serializer change that makes `voice_validated` and `public_fields` read-only for staff.
- The alb date is entered by staff with `members.write` (Administrator, Secretary); a member cannot set it
  and only chooses who sees it. It must not precede the birth date or lie in the future.
- Presidents: terms never overlap; a new open term closes the running one the day before. Terms are
  never deleted. Every change is in the activity log (`presidency.added`, `presidency.closed`).
- Reading of the requirement to confirm with the owner: one alb date per member, and a history grouped by
  date (who is named depends on each member's choice). Swahili strings are mine and need a native speaker.

## Owner priorities (28 December 2026)
1. Find liturgical songs quickly. 2. Take attendance and get reports at any time.
3. Follow and rehearse at home. 4. See one's identity.

## Online song search
- Needs `YOUTUBE_API_KEY` in the server environment (YouTube Data API v3). About 100 searches a day
  for the whole choir: answers are cached up to 30 days, 10 new searches per person per day.
- "Saved songs" keeps links on the phone. YouTube titles and channel names are dropped after 29 days and
  refreshed through `library/videos`. Videos are never stored.
- An agreement screen precedes the online search; the privacy notice is in Settings > About.
  The owner must review its text, and a native speaker the Swahili.
- Approved channels keep only their identifier. Human review needed: migration `songs/0004`.
- Still open: "Add to repertoire" copies the YouTube title into the choir's library, where it stays.
- Licence: AGPL-3.0-only (owner decision), readable in Settings > About. Sign-in history is in Settings.

## Settings and profile photo (version 1.1.0)
The three-dot menu holds Settings (theme, language, backup, second factor, install, about, version).
A new profile photo is previewed, then saved only after confirmation.

## Approved channels
Choristers only see online results from channels approved in the app by the choir master or an
administrator ("Approve this channel" under a result). Nobody has to supply a list in advance.
Human review needed: migration `songs/0003`.

## Choir history and carousel
- The administrator writes stories and adds photos in Settings (`history.write`); members read them in Choir history.
- Photos are re-encoded on the phone and stripped again by the server; a consent tick is required.
- Up to 8 ticked photos rotate beside the Songs title and are kept on the phone until sign-out.
- Human review needed: migration `members/0006`, the new right and photos of minors.
- Assumption to confirm: "names changeable in the app" means the titles of stories and photos.

## Cash dashboard
Both Cash screens were redesigned (frontend only). The reports panel offers month, year and all, the periods
that exist. Human review needed: cash register screens. Not checked on a real phone.

## Mock-up pass
Frontend only. The mock-ups show the choir's photo in every banner: the app draws windows instead, and shows
the administrator's carousel photos on Cash and Songs. Monthly trends compare with the previous cash report.
Not checked on a real phone.

## Choir photos
The drawing in each banner and the photos take turns in the same place. Photos come from
`web/src/assets/photos/` (owner decision: shipped with the app, therefore public) and from the history editor.
The app no longer asks for a consent tick (owner decision); guardians' consent remains the owner's duty.

## Name and parish
"Chœur Mgr Christophe Munzihirwa" wherever it fits without harming the layout (owner rule: looks first).
Parish: "Paroisse Saints Anges Gardiens de Namianda".

## Notifications and messages
- **Notifications** (`api/notifications`): one row per person and event, no sentence stored. Events: new
  rehearsal, absent or late mark, declared/approved/rejected payment, approved account, message, new song.
  Read state is kept per person and queued on the phone when offline. No push notifications.
- **Messages** are the announcements, now with an audience (whole choir or one voice). Publishing needs
  `announcements.write`. No private chat.
- **Retention** (1 GB server): alerts 60 days and 50 per person; messages 180 days and 50 in all. Text only.
- Both are pruned when a new one is created, not by a scheduled job.
- Human review needed: migrations `notifications/0001` and `announcements/0002`, and who receives what.
- Alerts are not in the encrypted backup (they expire anyway).
- Gap: there is no way to reset a forgotten PIN.

## Suggestions about the app
Help screen: any member writes (500 characters, 5 a day); `feedback.read` (Administrator) lists, deletes and is
notified. Kept 180 days, 100 at most. Needs a connection. Human review: migration `feedback/0001` and the new right.

## Song search and text size
Songs are searched in titles and lyrics, ignoring accents, and filtered by season and part of the Mass.
It works offline. Text is smaller by default; Settings offers three sizes. Sizes in CSS must use `rem`.

## Cash alerts
Whoever can read the cash register (Administrator, Treasurer) gets a bell alert when money comes in (`payment_in`) or goes out (`payment_out`), with the amount.
The person who recorded it is not alerted. It fires when a cash entry is recorded and when a treasurer approves a member's payment.
The member still gets `payment_approved` or `payment_rejected`. The bell asks for news when the app returns to the screen, then at most once a minute.
Not done: push notifications while the app is closed (needs a service worker push and a server key), and alerts for low balances.
Swahili wording of `alert_payment_in` and `alert_payment_out` needs a native speaker.

## Decisions of 31 December
No list of allowed score sites: the owner finds it unnecessary. The licence entered with each link is the check.

## Rehearse at home
"To learn" lists the songs of the coming rehearsals; each person ticks the ones they know (kept on the phone).
A song may link to a score (https only) with a stated licence: public domain, Creative Commons or permission.
The score is not copied into the app, so it needs a connection. Migration `songs/0006`: human review.
The song sheet shows the publishing site (for example `cpdl.org`) next to the licence.

## History pages
`GET /api/v1/history` returns five stories; `?offset=` gives the next ones. The carousel is unchanged.

## Member record and account (owner review, item 17)
A person's name, phone and e-mail live on the member record (`members/identity.py`). The account keeps a copy for sign-in and lists,
refreshed after every save of the member that touches those fields, so the two cannot disagree. Photo and profile saves leave the account alone.
- A phone or e-mail already held by another account is refused with `already_used` and nothing changes. Two records without an account may share one.
- An empty phone or e-mail is stored as null on the account, so the unique rule ignores it.
- Linking (`ensure_member`) lets a blank record take the sign-up phone and e-mail from the account, so nothing given at sign-up is lost.
- Tests: `api/tests/test_identity.py`, one per role that can edit. No migration.

## Profile photo (owner review, items 2 and 10)
- Choosing a picture opens a framing screen (`web/src/ui/reframe.js`, geometry in `web/src/core/reframe.js`): drag to move, slider to zoom,
  arrow keys and +/- from a keyboard, Escape to cancel. The picture always covers the arch. The saved file is 240x388 JPEG without location data.
- The same flow runs from three places: the camera badge on Me (pick, frame, save, back, no detour), "Change photo" on the profile view, and the edit form.
- Fewer taps: "My profile" on Me opens the edit form directly (two taps from the tab bar). The name at the top of Me opens the profile as others read it.
  The old "Validate the photo" step is gone: confirming in the framing screen saves.
- Photos are one text column on the member record, overwritten in place. Replacing or removing one leaves no copy: no file storage, no history table,
  and the journal stores ids only (`test_a_replaced_or_removed_photo_leaves_no_copy_behind`). The SQLite file keeps its size but reuses the freed space.
  Old backups still hold the photo of their day: they follow the backup retention, not this rule.
- Swahili wording of the new texts needs a native speaker.

## Tone, Home song and back (owner review, items 3, 6, 7 and the rest of 11)
- **Tone.** Rewritten in fr, en and sw: the suggestion note ("Tell us what we can improve. Your name is attached. Do not write your PIN."),
  the licence summary, and the five sections of the Privacy screen. No hosting provider is named any more (`i18n-keys.test.js` checks it).
  The YouTube section keeps what the YouTube API terms require: it says the API services are used, what is sent, the 30 days, and the links stay at the bottom.
- **Home song.** Home uses the same card as Songs (`songRow` in `songList.js`), in both layouts. The old wine panel and its own play button are gone.
- **Back.** The bell screens (Notifications, Messages, Help) return to the tab where the bell was tapped, not always to Home.
  Accounts and pending accounts take a `goBack`: opened from Administration they return there, from Me they return to Me.
  Rule: a screen reachable from more than one place takes a `goBack` function; never hard-code its parent.
- Swahili wording needs a native speaker.

## Parent role and Administration dashboard (owner review, items 15 and 16)
- **Parent** is a committee seat held by a staff person. Rights: `attendance.read` and `cash.read` only. It reads the whole cash and attendance reports (screens, PDF and Excel) and changes nothing. Tests: `tests/test_parent_role.py` checks every route (200 for the reports, 403 for admin, members, accounts and every write).
- Parent gets the cash alerts (`payment_in`, `payment_out`) because alerts go to every role with `cash.read`.
- **Open decision for the owner:** TOTP is asked only from the Administrator and the Treasurer. Parent and President are not asked. Say if either should be.
- `President` is now also in the role checkboxes of the account screen (it was missing there). Swahili "Mzazi" needs a native reader.
- `admin/dashboard` also returns `week` (7 days in Africa/Lubumbashi, oldest first: actions and refused sign-ins) and `recent` (5 latest actions).
- Administration screen: banner, a "To do" panel (only what is above zero: accounts to approve, payments waiting, refused sign-ins in 24 h; each opens its screen, the last one with the "refused" filter already set), four stat cards, a 7-day bar chart (bars with refused sign-ins get an outline; the chart has a text alternative), the 5 latest actions, then tiles to the journals, accounts, system information, archive and trash.
- Checked at phone size with the administrator and the Parent. Not tried on a real phone. Desktop and dark theme not checked.

## Start-up time (owner review, items 4 and 5)
- Item 4 (video looks frozen) was fixed by pull request #56: a loading sign stays until the video appears.
- Item 5 (opening takes more than 5 seconds). Cause found in `web/src/sw.js`: every opening asks the network for the page first and waited up to 4 seconds before falling back to the saved copy, so a poor connection cost 4 seconds before anything showed. The wait is now `PAGE_WAIT` = 1.5 seconds.
- Measured in headless Chromium with the page request stalled: first content after 4073 ms before, 1569 ms after. A good connection still gets the newest page; a new version still arrives through the update prompt.
- Not measured: a real phone, a real mobile network, the time the first Home data takes to arrive. If the app is still slow on a phone, measure those next.

## Choir history screen (owner review, item 12)
Frontend only, no migration. The page is now a banner and three tabs: Our story, Alb ceremonies, Presidents (the tab chosen stays while the screen is open).
- Ceremonies sit on a vertical gold line, grouped by year (newest first), one card per date with the number of choristers. Names show only when the members allowed it, three at most, then "and n others".
- Presidents sit on the same line, newest first. The running term is outlined and tagged "Current president", and every term shows its length in years and months.
- The line draws itself once when a tab opens (off when the phone asks for reduced motion). Helpers live in `web/src/core/timeline.js` with tests in `web/tests/timeline.test.js`.
- Editing is unchanged: the same forms, the same rights (`alb.write`, `presidents.write`).
- Checked at phone size as the administrator with fictitious data. Not checked: a real phone, desktop, dark theme, a very long list. The Swahili texts need a native speaker.

## Archived messages on the Messages screen (owner review, item 13, rest)
- Pull request `feat/archive` already archived announcements older than 30 days on Home and flagged finished rehearsals. The Messages screen still listed everything.
- It now keeps recent messages on top and folds older ones into "Archived announcements (n)". The 30-day rule lives once in `web/src/core/archive.js` (`isOld`, tested in `web/tests/archive.test.js`); Home uses the same function.
- Checked with a 45-day-old fictitious message at phone size as the administrator and a chorister: one recent card, one folded archived card. Not checked on a real phone.

## Roll-call follow-up (owner review, item 14b, first part)
Migration `attendance/0003_follow_up`: **human review**. It adds three "done at" fields on `Rehearsal` (`reminded_at`, `missed_logged_at`, `counted_at`), `Schedule.reminder_minutes` (default 30), and marks every rehearsal that already ended as followed up, so nothing is announced for the past after the release.
- `attendance/schedule.py follow_up()` runs when someone opens the app (no scheduler on the free host), next to `ensure_next()`. Each step is claimed with a conditional update first, so two phones opening together do it once.
  1. **Reminder:** `reminder_minutes` before the start, the bell tells those who hold `attendance.write` (Administrator, Discipline officer, Secretary) and the designated stand-ins "The roll call is about to start".
  2. **Roll never taken:** one hour after the end, with no mark at all, the audit log gets `attendance.missed` (actor empty, shown as "The system"). If marks arrive later, `attendance.taken_late` is logged with the sender and the time.
  3. **Count:** once the rehearsal is over and marks exist, everyone gets "Present at the rehearsal: n present" (present plus late), once.
- Administrator: "Roll call reminder, minutes before" in Choir settings (5 to 240).
- Only rehearsals that ended less than 14 days ago are followed up.
- **Limit:** the count is sent at the first opening after the end: a phone that sends its marks in pieces could make it too low.
- Tests: `tests/test_follow_up.py` (9). Checked at phone size with fictitious rehearsals: bell shows the reminder and the count, the log shows the missed roll. Not checked on a real phone.

## Roll-call stand-ins (owner review, item 14b, second part)
Migration `accounts/0004_roll_stand_in` (one boolean on `User`) and a **change of rights**: **human review**.
- The Secretary now takes the roll by her role (`attendance.write` added in `ROLE_PERMISSIONS`), like the Administrator and the Discipline officer. This was the owner's decision on 2027-01-02.
- Any other staff member (President, Choir master, Treasurer) takes it only when the administrator designates them: a checkbox "Can stand in for the roll call" on the account screen (`POST accounts/<id>/stand-in`, same right as assigning roles). Parent is never eligible (read-only seat).
- `members/permissions.py`: `by_role(user)` is what the roles give; `allowed(user)` adds `attendance.read` and `attendance.write` for a designated stand-in who still holds a staff role. Removing every staff role clears the designation (`services.set_roles`).
- Logs: `account.stand_in_changed` (who, on or off) and `attendance.substitute` (once per stand-in and rehearsal) when someone who does not take the roll by role sends marks. Designated stand-ins also get the roll reminder.
- Account list shows a "stand-in" tag. Tests: `tests/test_stand_in.py` (9).
- Checked at phone size as the administrator (designated a President, tag appeared). Not checked: signing in as the stand-in on a phone, a real phone.
- **Item 14 is now closed** (14c and 14d are described further down).

## Eligibility to sing on Sunday (owner review, item 14c, first part)
Migration `attendance/0004_eligibility` (two fields on `Schedule`): **human review**. It touches minors' profiles and contributions, so the rules below need the owner's eyes.
- Settings (Choir settings, administrator): **minimum roll calls in the week** (`min_rolls`, 1 to 7, default 3) and **require dues up to date** (`require_dues`, default off, so no child is kept out of the choir over money until the owner turns it on).
- Rule (`attendance/eligibility.py`): the week that counts is the seven days before the coming Sunday, from the previous Sunday 00:00 to Saturday midnight in Africa/Lubumbashi. `present` and `late` count, `absent` and `excused` do not. The coming Sunday is today when today is a Sunday.
- **Assumption to confirm:** the required number is `min(min_rolls, rehearsals held that week)`. A week with only two rehearsals asks for two, so nobody is locked out by the calendar; a week with none asks for none.
- Dues: `cash.services.statement(member)["late_months"] == 0`. Exempt members always pass.
- `GET me/eligibility` returns the Sunday, the roll calls attended and required, the dues state (null when not required) and the verdict. Each member sees only her own, as a card "Singing on Sunday" at the top of "My profile".
- A member marked absent gets an alert "Rehearsal missed: roll calls this week: a of r", once per rehearsal (`roll_goal`).
- Tests: `tests/test_eligibility.py` (9). Checked at phone size: the card and the two new settings fields. Swahili texts need a native reader.
- **Not done:** a list for the Discipline officer of who may sing this Sunday.

## Sunday Masses sung (owner review, item 14c, second part)
Migration `attendance/0005_sung_mass` (new table `SungMass`): **human review**.
- A record is a Sunday date plus which of the three Masses (1, 2 or 3). The database refuses a fourth Mass and a duplicate (`one_record_per_mass`, `mass_is_one_to_three`).
- Only the Administrator records or removes (`mass.write`). Everyone who can read attendance reads the history (`attendance.read`: Administrator, President, Secretary, Choir master, Discipline officer, Parent).
- Rules I chose, to confirm: the date must be a **Sunday** (no weekday feasts) and must **not be in the future**. The three Masses of one Sunday are three records.
- Screen: Attendance tab, "Masses sung": the history by year on the same gold line as the choir history; the administrator gets "Record a Mass sung" (date, which Mass) and a two-tap "Remove" on each line. Both actions are in the activity journal (`mass.recorded`, `mass.removed`).
- Tests: `tests/test_masses.py` (6). Checked at phone size as the administrator and the Secretary. Swahili texts need a native reader.
- **Not done:** nothing yet links a sung Mass to who sang it.

## Attendance report by period (owner review, item 14d)
No migration. The presence list and the Excel route take a period instead of the fixed last twelve months.
- `GET reports/attendance` and `reports/attendance.xlsx` accept `period=month` (the 1st of this month to today) or `period=year` (default) with an optional `year=YYYY`. The current year runs from 1 January to today, an earlier year is taken whole. Days are local days in Africa/Lubumbashi, so a rehearsal at 23:30 stays in its own month.
- The first year is 2027 (`FIRST_YEAR` in `reports/views.py`, the year the app went live). Any other value answers 400 `invalid_period`. The answer also carries `from`, `to`, `year` and `years`, so the screen builds its buttons without guessing.
- Screen: Attendance tab, "Presence list": a row "This month / This year" under the banner, then one button per earlier year from 2028 on (none show today), and the dates and the number of rehearsals under it. The row scrolls sideways when many years pile up.
- Rights unchanged: everyone who holds `attendance.read` (Administrator, President, Secretary, Choir master, Discipline officer, Parent). The Excel button on the screen stays removed as the owner decided earlier; the route keeps working with the same period.
- Tests: `tests/test_attendance_period.py` (10, with the local-time edge and every reader role), `web/tests/period.test.js` (4). Checked at phone size as the Parent. Not checked: a real phone, a second year (no data yet), desktop, dark theme. Swahili text `mazoezi` needs a native reader.
- **Closes item 14.**

## Before release: owner review (2026-12-31), still being written
The owner is going through the app end to end. Items confirmed so far, not yet fixed:

1. **Error messages.** "Unknown error" is not acceptable. A connection problem must say so in plain words
   (e.g. "Vérifiez votre connexion"), not a generic or technical message.
2. **Profile photo.** Needs crop/reframe before saving, the way Facebook does it. Also: too many taps to
   reach the edit form itself — today it's Me -> My profile (read-only view) -> "Modifier mon profil" button
   -> the actual form. Cut the number of steps to get there, not the number of distinct screens.
3. **Back navigation.** Several sub-screens return to a fixed parent instead of the actual screen the person
   came from. In particular, every Settings sub-screen returns to Me instead of Settings, which is frustrating.
4. **(Done, pull request #56)** **Video playback on a poor connection** currently looks frozen/unresponsive. It must feel fast even when
   the network is bad (loading state, timeout, something visible happening).
5. **(Done, see "Start-up time")** **App startup takes more than 5 seconds.** Needs to be faster.
6. **Tone of writing.** "Suggérer une amélioration" (and anywhere else in the app) must read short, human and
   natural — stop writing in a justifying/defensive tone; go through the app for other instances of this.
7. **Song of the day on Home** should use the same look as the Songs screen/cards, not its own layout.
8. **Home verse.** "Cantate Domino canticum novum" (today's fixed verse) must be removed: the stated psalm has
   no real link to the actual day. Home keeps "Temps liturgique" (season), not a daily verse/psalm.

9. **Cash amount field.** "Recevoir" never accepts less than the configured due (no 1 FC, etc.); it starts at
   that amount and only goes up from there. "Dépenser" never accepts more than the current balance. The date
   is not a field: it is set by the server at the moment the entry is recorded, always.
10. **Deleted/replaced profile photos must not remain anywhere** (server storage, backups, history), to avoid
    silently filling up the database over time. Going forward only: no need to clean up what is already there.
11. **Privacy notice tone.** Reads generic and defensive, like a big-company policy. Make it sound human,
    without hedging/justifying language, and drop technical names the person has no reason to know (e.g.
    "PythonAnywhere") or similar implementation detail.
12. **(Done, see "Choir history screen")** **Choir history screen** feels static and rigid; needs a livelier presentation.
13. **(Done, see "Archived messages on the Messages screen")** **Archiving.** Announcements and events (rehearsals) from more than a month past their date move to an
    archive, out of the main list, the way choir history/songs already archive. Attendance does NOT get
    archived the same way: a past rehearsal just gets a status flag once it is over, so the active screens
    stay uncluttered, without a separate archive to browse.
14. **(Done, 14a to 14d)** **Rehearsal scheduling and roll-call workflow** (large item, several linked parts; 14d is described in "Attendance report by period"):
    - A new rehearsal defaults to 15:00; the default time and the weekday(s) of rehearsal are set once by the
      administrator in new settings "Paramètres du chœur". Once the weekdays are set, the app schedules and
      notifies the next rehearsal on its own; further upcoming ones are reachable via a "see more" (or similar).
    - A reminder/alert goes out to the discipline officer and other staff when the roll-call time is near (that
      lead time is also admin-configurable).
    - If the discipline officer is absent, another staff member can take the roll — specifically, one of the
      staff people the administrator has designated as allowed to substitute (not just anyone holding a staff
      role by default); this substitution is recorded in the logs.
    - If the roll call is never taken at all, the logs must record that too, including when (if ever) it was
      eventually done.
    - A notification goes out afterwards stating how many people were present that day.
    - Eligibility to sing a given Sunday Mass: counted over the week before that Mass, a member needs at least
      N roll calls attended, N set by the administrator (default 3, adjustable, e.g. to 4 or 5) — and, also per
      admin setting, being current with contributions. Each member can see in their own profile whether they
      are eligible. Separately, a member who misses a rehearsal gets a notification flagging it against that
      threshold.
    - The parish has exactly three Sunday Masses; when recording that a Mass was sung, the administrator states
      which of the three it was, and that date is stored (so the history of sung Masses, by date and which
      Mass, is kept).
    - **(Done)** A members' attendance report, covering from the start of the year to now, or just the current month, and
      later (from year 2027, when the app launched, onward) a choice of year.
15. **(Done, see "Parent role and Administration dashboard")** **New "Parent" role**: read-only access to everything a regular chorister sees, plus the full cash report
    and the full attendance report (not scoped to one child). "Parent" names a committee seat held by a staff
    person (confirmed by the owner) — not a literal parent/guardian scoped to their own child.
16. **(Done, see "Parent role and Administration dashboard")** **The Administration dashboard needs a real redesign** ("doit ressembler à du vrai" — needs to look
    genuinely designed, not a placeholder).
17. **Editing a member's info is out of sync with that person's own profile.** Changing someone's name (etc.)
    from Members updates the Member record but not their Profile, and the two must become the same, synced
    data, not two separate copies that can disagree.

List complete (owner confirmed 2026-12-31). Ready to start fixing, in whatever order the owner sets next.


## Scores
Decision (31 Dec): no automatic bulk download of scores. The licence is set score by score, not site by site:
CPDL gives each score its own licence, and some chant scores (Solesmes, before 1945) may still be protected.
A person with the Choir master right checks the licence on the source page, then enters the link and the licence.
Open ideas, none started: a list of allowed sites, a credit line (composer, editor), saving the PDF on the phone for licences that allow it.

### Fixed (pull request `fix/release-review-1`)
Items 1, 8, 9 and 11; item 3 for the Settings sub-screens. Cash rules are enforced by the server too.

### Fixed (pull request `fix/slow-video`)
Item 4: a loading sign stays until the video appears. The profile form no longer requires the sex field.

### Fixed (pull request `feat/archive`)
Item 10: a replaced photo is overwritten in the database; backups hold the current state only.
Old server copies (`~/db-before-*.sqlite3`) still contain old photos: delete them once a release is proven.
Item 13: announcements older than 30 days show in the archive; finished rehearsals are flagged.

### Done (pull request `feat/rehearsal-schedule`, item 14a)
Settings > Choir settings (administrator): usual days, time, length, place. The next rehearsal is created and
announced when someone opens the app; the free host has no scheduler. Still open: 14b (roll-call reminder,
stand-in) and 14c (eligibility for Mass). Migration `attendance`: human review.

## Welcome background
`web/public/welcome.jpg` comes from an image supplied by the owner, which appears to be AI-generated. The owner
asked for it despite the earlier "no generated images" rule. Replace it with a real or licensed picture if needed.

### Done (pull request `feat/screens-and-birthdays`)
Account editor, member forms, backup and second factor use the shared banner and cards (pending accounts
and the roles list had already been redesigned).
Birthdays ring the bell. Free-of-rights scores are postponed by the owner until the app is delivered and
hosted on a paid server. Item 14c is handled by another contributor.

### Fixed (pull request `fix/one-rehearsal-a-day`)
One rehearsal per day (a second one replaces it, marks kept). The roll-call screen has one main action.
Duplicates created before this change remain.
