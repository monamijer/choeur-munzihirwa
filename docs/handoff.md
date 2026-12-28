# Handoff: where the work stands

Read this first. Every pull request that changes behaviour updates it.

**Last updated:** 28 December 2026. Pull requests up to #22 are merged. Tag `v1.0.0` exists but predates
the redesign; the next release is `v1.1.0`, after birthdays, song search and a test on real phones.

## Done in the interface
| Area | State |
|---|---|
| Home | Split hero with drawn lancets, liturgy, next activity, song of the day, announcements (local archive), dues |
| Songs | Banner, season filters, search, card grid; YouTube links added by the choir |
| Attendance | Banner, rehearsal cards, two-column roll call, presence list without Excel download |
| Cash | Treasurer and member screens in the shared layout |
| Me | Identity banner and cards; wide profile, directory and choir history (alb ceremonies, presidents) |
| App bar | Back chevron on sub-screens, bell listing the latest announcements with an unread badge |

## Next task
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
`pytest` 78 passed, `npm test` 5 passed, build succeeded. Batch D was checked in headless Chromium
(Pixel 7 size) against a local backend as Administrator, Secretary and member. Still no real phone,
Safari or Firefox.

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
