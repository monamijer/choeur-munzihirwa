# Handoff: where the work stands

Read this first. Every pull request that changes behaviour updates it.

**Last updated:** 28 December 2026 (evening). Pull requests up to #26 are merged; the "feel" pass below is open. Tag `v1.0.0` exists but predates
the redesign; the next release is `v1.1.0`, after birthdays, song search and a test on real phones.

## Done in the interface
| Area | State |
|---|---|
| Home | Split hero with drawn lancets, liturgy, next activity, song of the day, announcements (local archive), dues |
| Songs | Banner, season filters, search; full-width video cards as on YouTube (picture, title, short description) |
| Attendance | Roll call and presence list are tables: one line per person, date and column letters stay under the app bar |
| Cash | Treasurer and member screens in the shared layout |
| Me | A plain row (picture, name, role) and grouped list rows, as in a messaging app; no figures, no titles |
| App bar | Back chevron on sub-screens, bell listing the latest announcements with an unread badge |

## Next task
0. **Bulk alb ceremony (owner request, not built yet).** "Prise d'aube" is the ceremony that welcomes new choristers.
   The Administrator or a new **President** role (`alb.write`) records one ceremony for many members at once:
   a date and a checklist (search, select all) of members without an alb date, all or nothing, one `alb.set`
   log entry per member plus `alb.ceremony`. Needs `President` in `accounts.services.ROLES`, `ROLE_PERMISSIONS`,
   an endpoint `POST /api/v1/alb`, tests per role, and a screen reached from Choir history.
   Members have UUID primary keys (send ids as strings). Block the whole ceremony if a member already has another date.
1. Test on a real Android phone and an iPhone, against the real backend, including an offline roll call.

Then, in any order:
- Screens not redesigned yet: pending accounts, roles, members, backup, second factor, and the edit forms.
- The bell also lists announcements archived on Home.
- The Excel downloads of the cash reports are still there; the owner only asked to remove the presence one.
- Birthdays in the header notifications (they show on Home).
- The verse on Home rotates through four fixed verses. It is not the psalm of the day.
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

## Requirements
Item by item in `v2-requirements.md`.

## Owner decisions not yet in the requirements
- Songs: YouTube **links** organised by liturgical season, opened or embedded on tap. Videos are never stored.
- Downloading scores that are free of rights (batch F) stays in scope; nothing replaces it. Check each licence.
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
Never commit photos: the repository is public and they show minors. The administrator adds them in the app
(Settings > Write the choir history) with the consent tick. Home redesign: waiting for the owner's picture.
