# Handoff: where the work stands

Read this first. Every pull request that changes behaviour updates it.

**Last updated:** 28 December 2026. Pull requests up to #18 are merged. Tag `v1.0.0` exists but predates
the redesign; the next release is `v1.1.0`, after birthdays, song search and a test on real phones.

## Done in the interface
| Area | State |
|---|---|
| Home | Split hero with drawn lancets, liturgy, next activity, song of the day, announcements (local archive), dues |
| Songs | Banner, season filters, search, card grid; YouTube links added by the choir |
| Attendance | Banner, rehearsal cards, two-column roll call, presence list without Excel download |
| Cash | Treasurer and member screens in the shared layout |
| Me | Identity banner and cards; wide profile, directory and login history |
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
`pytest` 66 passed, `npm test` 5 passed, build succeeded. The interface was checked in headless
Chromium with mocked data only: no real phone, Safari, Firefox or real backend.

## Owner priorities (28 December 2026)
1. Find liturgical songs quickly. 2. Take attendance and get reports at any time.
3. Follow and rehearse at home. 4. See one's identity.

## Online song search
- Needs `YOUTUBE_API_KEY` in the server environment (YouTube Data API v3). About 100 searches a day
  for the whole choir: answers are cached 30 days, 10 new searches per person per day.
- "Saved songs" keeps titles and links on the phone. Videos cannot be played offline: YouTube's
  terms forbid downloading them.
- To do before release: a privacy notice mentioning YouTube, as its API terms require.

## Settings and profile photo (version 1.1.0)
The three-dot menu holds Settings (theme, language, backup, second factor, install, about, version).
A new profile photo is previewed, then saved only after confirmation.

## Approved channels
Choristers only see online results from channels approved in the app by the choir master or an
administrator ("Approve this channel" under a result). Nobody has to supply a list in advance.
Human review needed: migration `songs/0003`.
