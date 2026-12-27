# Handoff: where the work stands

Read this first. Every pull request that changes behaviour updates it.

**Last updated:** 27 December 2026, after pull request #7. Not released: no `v1.0.0` tag yet.

## Next task
**Songs** (`web/src/features/songs.js`): YouTube links by liturgical season and a better layout.
Then **Home**.

## Status of `v2-requirements.md`
| Batch | Done | Still open |
|---|---|---|
| A: fixes | All six items | - |
| B: accounts and profile | Voice at registration and validation, profile with per-field visibility and photo, father and mother, suspension, login history | Birthdays in notifications and header (only shown in the choir directory) |
| C: cash and payments | Payment requests with a chosen treasurer, member payment sheet (PDF), cash report (PDF) | Real-time alerts, event reports |
| D: alb taking | - | Everything |
| E: administration | Encrypted backup and restore, roles, activity is recorded | Dashboard, journal screens, trash, archive, about, privacy policy |
| F: home and songs | Latin psalm verse, liturgical season, song library | Daily readings, videos, scores |
| G: user guide | - | Everything |

## Owner decisions not yet in the requirements
- Songs: YouTube **links** organised by liturgical season, opened or embedded on tap. Videos are never stored.
- Downloading scores that are free of rights (batch F) stays in scope; nothing replaces it. Check each licence.
- Deploy only for a release, by running the `Deploy web` workflow by hand.

## Before real data is used
- Written guardian consent for minors.
- Legal advice on hosting personal data outside the DRC.
- A native speaker reviews `web/src/locales/sw.json`.
- A backup restored once, and a test on a real Android phone and an iPhone.

## How to work here
1. Branch from an up-to-date `main`, one topic per pull request.
2. Follow `CLAUDE.md`; run `pytest` in `api/` and `npm test && npm run build` in `web/`.
3. Update this file and `ui-review.md` before opening the pull request.
