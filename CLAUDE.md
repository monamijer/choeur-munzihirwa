# CLAUDE.md — Build Rules

Read `docs/intent.md` and `docs/spec.md` before any change.

## Conventions
- Code, identifiers, files, comments, commits: English. Interface texts: i18n keys.
- Backend: Django 5.2 LTS, DRF, one app per domain. Business rules in `services.py`, permissions in `permissions.py`.
- Frontend: ES modules, no framework; `textContent`, never `innerHTML` with data.
- Money: integers in FC. Dates: UTC in database, displayed in `Africa/Lubumbashi`.
- No secrets or real data in Git (public repository).
- Commits: `feat:`, `fix:`, `test:`, `docs:`.

## Order of a change
model → migration → service and tests → API and permission tests → interface → offline → translation → review → commit.

## Tests
- `pytest`: business rules, rights of **each role** on each route, sync idempotence.
- `vitest`: outbox, display calculations, i18n.
- `playwright`: login, call in airplane mode, checkout.
- A batch is done when its tests pass and it has been tried on a real phone.
- Mandatory human review: authentication, cash register, minors, permissions, migrations.

## Directory tree
```
.github/workflows/   ci.yml, pages.yml
api/
  config/            settings, urls, wsgi
  accounts/ members/ events/ songs/ announcements/
  cash/ sync/ audit/
  requirements.txt
web/
  public/            manifest.json, icons/, fonts/
  src/
    core/            router, api, db, outbox, i18n, auth
    ui/              components, tokens.css
    features/        home, attendance, songs, cash, me, admin
    locales/         fr.json, en.json, sw.json
    sw.js
  tests/
docs/                intent.md, spec.md
CLAUDE.md
```

## Batches (December 26, 2026 – January 8, 2027)
| Batch | Day | Content | Accepted when |
|---|---|---|---|
| 1 | 1 | Skeleton, CI, installable PWA, deployment on both sides | The app opens on a phone, `/api/v1/health` responds |
| 2 | 2–3 | Accounts, PIN, validation, roles, TOTP, audit | Permission tests pass |
| 3 | 4 | Members and Excel import | 100 fictitious records imported without duplicates |
| 4 | 5–6 | Rehearsals, attendance call, offline queue | Call in airplane mode, nothing lost |
| 5 | 7 | Home and songs | Songs readable offline |
| 6 | 8 | Announcements and sharing | Share menu opens on Android and iPhone |
| 7 | 9–11 | Cash register, locks, correction requests | Exact balances on test cases |
| 8 | 12 | Backup and restore | Successful restore on empty database |
| 9 | 13 | Swahili, English, accessibility | Complete flows in all 3 languages |
| 10 | 14 | Trial with 5 members, fixes | Criteria from `intent.md` measured |

In case of delay, postpone in this order: announcements, reports, Excel import.

## Release
- Work and test locally. Deploy only when releasing `v1.0.0` (manual workflow).
- Local database: `DJANGO_DEBUG=1 python manage.py migrate` after each pull that adds a migration.
