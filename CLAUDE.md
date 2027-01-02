# CLAUDE.md — Build Rules

**Start with `docs/handoff.md`** (where the work stands), then `docs/v2-requirements.md`, `docs/intent.md` and `docs/spec.md`.
Every pull request that changes behaviour updates `docs/handoff.md`.

## Conventions
- Code, identifiers, files, comments, commits: English. Interface texts: i18n keys.
- Backend: Django 5.2 LTS, DRF, one app per domain. Business rules in `services.py`, permissions in `permissions.py`.
- Frontend: ES modules, no framework; `textContent`, never `innerHTML` with data.
- Rights come from `ROLE_PERMISSIONS` in `members/permissions.py`. Presidents are written only with `presidents.write` (Administrator); the alb date only with `members.write`; a member never sets either.
- Parent is a read-only committee seat: `attendance.read` and `cash.read` only. Any new route must keep it at 403 unless it is a report; `tests/test_parent_role.py` lists every route.
- Money: integers in FC. Dates: UTC in database, displayed in `Africa/Lubumbashi`.
- No secrets or real data in Git (public repository).
- A screen reachable from more than one place takes a `goBack` function: never hard-code its parent.
- Profile photos are one column on the member record, overwritten in place, framed by `web/src/ui/reframe.js`. Never add file storage or a photo history.
- Commits: `feat:`, `fix:`, `test:`, `docs:`.

## Interface layout
- Tabs share one layout: `.split-page` with a `.page-banner`, an optional `.page-side` and the content. Home has its own `.home-page`.
- A sub-screen keeps a `button(t.back, …, "link")`: the app bar chevron presses it.
- Colors come from tokens; define a token before using it.
- One style block per screen: edit it, do not stack a new version on top.
- Check 360 px and desktop, light and dark.
- Lists of people are tables (one line per person, sticky head), never one card per person.
- Offline: `api()` keeps a copy of every GET. Start a screen with `tab(...)`; pass `{ quiet: true }` for background calls; never write a "no connection" text. A page without a copy shows the ring until the network returns.
- Opening: `sw.js` gives the network `PAGE_WAIT` (1.5 s) to answer for the page, then serves the saved shell. Never raise it: a poor connection must not delay the opening.
- No scheduler on the free host: time-based steps (`attendance/schedule.py ensure_next`, `follow_up`) run when someone opens the app and must claim their step with a conditional update first, so they happen once.
- Roll call: Administrator, Discipline officer and Secretary take it by role; another staff member only when designated (`User.roll_stand_in`). Use `by_role(user)` to know if someone stands in; log it, never hide it.
- Rights come from `ROLE_PERMISSIONS` in `members/permissions.py`: presidents are written only with `presidents.write` (Administrator); alb ceremonies with `alb.write` (Administrator, President); a member never sets either. The dashboard, the activity and sign-in journals and the system information need `admin.read` (Administrator only); restoring from the trash needs `trash.write`. Announcements and songs are soft-deleted (`deleted_at`): read them through `Model.live`, never `Model.objects`, unless the code is about the trash.
- The phone back button runs `goUp()`: every sub-screen keeps its `button(t.back, parent, "link")`. Tabs write `#tab` in the address, so a reload keeps them.
- No zoom for now (owner decision, see handoff): do not add elements that rely on pinch zoom.

## One truth for a person
Name, phone and e-mail are edited on the member record; `members/identity.py` copies them to the account. Never edit the copy on the account.

## Reports
- Attendance reports take a period (`month`, or `year` with `year=YYYY`); the first year is 2027 (`FIRST_YEAR`). Days are local days in `Africa/Lubumbashi`, never UTC days.

## Order of a change
model → migration → service and tests → API and permission tests → interface → offline → translation → review → commit.

## Tests
- `pytest` in `api/`: business rules and the rights of each role.
- `npm test` in `web/` (`node --test`): translation keys and liturgical calendar.
- By hand on a phone: sign-in, roll call offline, a payment.
- Mandatory human review: authentication, cash register, minors, permissions, migrations.

## Directory tree
```
.github/      workflows (ci.yml, pages.yml), pull_request_template.md
api/          config/ accounts/ members/ attendance/ songs/ announcements/ cash/ reports/ backup/ tests/
web/src/      core/ (api, i18n), features/ (one file per screen), ui/, locales/, sw.js
web/tests/    node --test
docs/         handoff.md, v2-requirements.md, ui-review.md, intent.md, spec.md
```

## Release
- Work and test locally. Deploy only when releasing `v1.0.0` (manual workflow).
- Local database: `DJANGO_DEBUG=1 python manage.py migrate` after each pull that adds a migration.
- Texts of the Mass (readings, psalms, prayers) are never copied into the repository or the app: link to the publisher. Only public-domain texts, with their source named in `docs/handoff.md`, may be stored.

- Scores are never downloaded in bulk or copied into the app: store only a link and a licence, checked by a person for each score.
