# Handoff: where the work stands

Read this first. Every pull request that changes behaviour updates it.

**Last updated:** 27 December 2026, after pull request #15 (Me layout pending review). Not released: no `v1.0.0` tag yet.

## Next task
All five tabs share the new layout. Then:
- test on a real Android phone and an iPhone, against the real backend;
- review the Me sub-screens (profile, directory, login history) on wide screens;
- announcements on Home do not redraw when the library first arrives;
- birthdays on Home and in notifications are still open;
- add `web/public/home.jpg` only with consent from everyone pictured (guardians for minors): the repository is public.

Still to do for songs: scores that are free of rights (batch F), with a licence check for each source.

## Status of `v2-requirements.md`
| Batch | Done | Still open |
|---|---|---|
| A: fixes | All six items | - |
| B: accounts and profile | Voice at registration and validation, profile with per-field visibility and photo, father and mother, suspension, login history | Birthdays in notifications and header (only shown in the choir directory) |
| C: cash and payments | Payment requests with a chosen treasurer, member payment sheet (PDF), cash report (PDF) | Real-time alerts, event reports |
| D: alb taking | - | Everything |
| E: administration | Encrypted backup and restore, roles, activity is recorded | Dashboard, journal screens, trash, archive, about, privacy policy |
| F: home and songs | Latin psalm verse, liturgical season, song library with YouTube links by season | Daily readings, scores |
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

- Frontend Stage 1–2 polish (tokens, active locale status, Home sections): drafted in `web/src/style.css`, `web/src/main.js`, `web/src/features/songs.js`.

- Home announcements can be archived locally (localStorage `archivedAnnouncements`); a real archive field is still missing from the API.

- Home v3: hero with rose window, liturgy card, activity, song of the day, archiveable announcements, dues row; desktop grid scoped to `.home-page` (other tabs fixed).

- Home v4: desktop Home widened to 76rem (other tabs unchanged), hero uses the rose window + motto + gold CTA, liturgy merged into one burgundy page, mobile bottom padding accounts for tabs and update banner.

- Home v5: fixed duplicate GREETING_KEYS that broke the Vite build; Home v4 CSS replaced; desktop widening now driven by main:has(.home-page) instead of data-tab.

- Home v6: the stacked v2-v5 CSS is replaced by one block. Split hero (text and drawn lancets; `public/home.jpg` replaces the drawing), liturgy/activity/song in three columns from 68rem, community and dues below.
