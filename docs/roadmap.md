# Pre-release roadmap

**Status:** planning baseline, not a claim that every item has been re-tested.
**Source of truth:** owner-confirmed review checklist in `docs/handoff.md`, version requirements in `docs/v2-requirements.md`, and interface history in `docs/ui-review.md`.
**Working language:** English for issues, pull requests, code comments and technical documentation. Keep user-facing translations in the existing i18n workflow.

## Delivery rules

- One focused pull request per coherent change; avoid combining unrelated UI and backend work.
- Branch from the latest `main`; rebase before review if `main` moves.
- Every PR must include tests, migration notes where relevant, and updates to `docs/handoff.md` and/or `docs/ui-review.md`.
- Run backend tests (`pytest` in `api/`) and frontend tests/build (`npm test && npm run build` in `web/`).
- Do not deploy automatically. Production deployment remains a deliberate manual action through the Deploy web workflow.
- Human review is mandatory for permissions, authentication, cash, minors' data, migrations, privacy and backup/restore.
- No real member data in test environments; use fictitious records.

## Phase 0 — repository hygiene and PR recovery

### PR-00: Resolve documentation conflict and establish this roadmap
- [x] Resolve the conflict in `docs/ui-review.md` by retaining both the Carousel placement and Navigation sections.
- [x] Add this English roadmap.
- [ ] Review other tracked files for conflict markers before declaring repository hygiene complete.
- Acceptance: no unresolved Git conflict markers remain in tracked documentation; both retained sections are present.

### PR-01: Recover the score-source change
- [ ] Rebase the score-source branch/PR #45 onto the latest `main`.
- [ ] Resolve documentation and code conflicts without dropping unrelated changes.
- [ ] Confirm the score-source behaviour, licence display and source-domain display.
- [ ] Run frontend tests and build; verify the PR is mergeable before requesting review.
- Acceptance: source domain and licence are displayed correctly; no regression to score links; CI passes.

## Phase 1 — correctness, data integrity and security

### PR-02: Cash amount and server timestamp validation
- [ ] Enforce the configured due as the minimum receivable amount.
- [ ] Enforce that spending cannot exceed the current balance, on both client and server.
- [ ] Remove client-editable transaction dates; use a server-generated timestamp.
- [ ] Add tests for boundary values, concurrent spending and invalid requests.
- Acceptance: API rejects invalid amounts even if client-side validation is bypassed.

### PR-03: Synchronise member and profile identity data
- [ ] Identify the canonical source of truth for shared identity fields.
- [ ] Make member edits update the corresponding profile consistently, including validation and permissions.
- [ ] Add regression tests for edits through both interfaces and API paths.
- Acceptance: no supported edit path can leave the member and profile records inconsistent.

### PR-04: Profile-photo lifecycle and privacy
- [ ] Define deletion semantics for replaced/deleted profile photos across active storage and application-managed copies.
- [ ] Ensure deletion does not leave orphaned files or stale references; document backup retention limits accurately.
- [ ] Review photo handling for minors, consent, access control, metadata stripping and CSP.
- [ ] Add tests for upload, replacement, deletion, unauthorized access and cleanup failure.
- Acceptance: application-managed active storage contains no orphaned replaced photos; backup retention is explicit and honest.

### PR-05: Permissions, privacy and backup/restore review
- [ ] Review role permissions and sensitive endpoints, especially cash, attendance, member data and administration.
- [ ] Review data retention and access to activity/sign-in logs involving minors.
- [ ] Rewrite the privacy notice in plain language without exposing unnecessary infrastructure details.
- [ ] Restore a real backup in a controlled test environment and record the result.
- [ ] Obtain written guardian consent before using minors' photos or personal data in production.
- [ ] Obtain jurisdiction-specific legal advice before production use of personal data hosted outside the DRC.
- Acceptance: human reviewer signs off the permission matrix, privacy text, retention policy and successful restore test.

## Phase 2 — core user experience

### PR-06: Error states and slow-network feedback
- [ ] Replace generic "Unknown error" messages with short, actionable, translated messages.
- [ ] Make video loading, timeout, retry and failure states visible on slow or unavailable networks.
- [ ] Test offline and intermittent connectivity without duplicate writes.
- Acceptance: users can tell whether an action is loading, succeeded or failed, in all supported languages.

### PR-07: Navigation and profile editing flow
- [ ] Correct back navigation so each settings sub-screen returns to Settings and preserves the actual navigation context where possible.
- [ ] Reduce the steps needed to reach profile editing without removing necessary review/confirmation.
- [ ] Add profile-photo crop/reframe before upload and preserve client-side metadata stripping.
- [ ] Add navigation and upload tests.
- Acceptance: back navigation returns to the expected parent; users can crop and preview a photo before saving.

### PR-08: Home, songs and choir-history polish
- [ ] Make the Home song-of-the-day card match the Songs card design.
- [ ] Remove the fixed daily verse/psalm from Home; retain the liturgical season and colour/readings link as specified by owner decisions.
- [ ] Improve the Choir history presentation without inventing data.
- [ ] Review copy across the app for concise, natural wording, including "Suggest an improvement".
- Acceptance: no fixed verse is presented as the day's psalm; shared song-card language is consistent; copy is reviewed in French, English and Swahili.

### PR-09: Performance and responsive/browser verification
- [ ] Measure startup time on representative low-end phones and establish a baseline.
- [ ] Profile and reduce startup work; do not hide loading or defer critical errors.
- [ ] Verify 360 px layouts, light/dark themes, desktop, Safari, Firefox and real Android/iOS devices.
- [ ] Re-check attendance table contrast, sticky headers, zoom/accessibility behaviour and YouTube thumbnails.
- Acceptance: measured startup improvement and a documented device/browser test matrix.

## Phase 3 — choir operations

### PR-10: Event and announcement archiving
- [ ] Archive announcements and rehearsal events more than one month after their date.
- [ ] Keep attendance records available; mark past rehearsals as completed rather than moving attendance into a separate archive.
- [ ] Add tests for month boundaries, timezone handling, restore and permissions.
- Acceptance: active lists remain uncluttered and historical attendance remains reportable.

### PR-11: Rehearsal schedule and choir settings
- [ ] Add administrator-configurable rehearsal weekdays and default time (15:00).
- [ ] Generate upcoming rehearsals from the configured schedule, with a clear way to see more.
- [ ] Add configurable reminders for staff before roll-call time.
- [ ] Handle schedule edits, duplicate prevention, timezone and daylight-saving assumptions explicitly.
- Acceptance: schedule generation is deterministic, idempotent and covered by tests.

### PR-12: Roll-call delegation, audit and notifications
- [ ] Allow only administrator-designated substitute staff to take roll call when the discipline officer is absent.
- [ ] Record the responsible person and substitution in the activity log.
- [ ] Record when roll call was not taken, and when it was eventually completed.
- [ ] Notify staff of the final attendance count.
- [ ] Add permission, audit-log and notification tests.
- Acceptance: every roll-call outcome is auditable and unauthorized substitutes are rejected by the API.

### PR-13: Eligibility, Mass history and attendance reports
- [ ] Add configurable minimum attendance threshold (default 3) and optional contribution-current requirement.
- [ ] Calculate eligibility for each Sunday Mass using the preceding week's attendance, with clear rules for the week boundary.
- [ ] Show each member their own eligibility and notify/flag missed rehearsals as specified.
- [ ] Record which of the parish's three Sunday Masses was sung and its date.
- [ ] Add attendance reports for current month, year-to-date and selectable years from 2027 onward.
- Acceptance: calculations are explainable, reproducible and tested at boundary dates; access is role-scoped.

### PR-14: Parent committee role and administration redesign
- [ ] Add the Parent role as a committee/staff role, not a guardian-linked child account.
- [ ] Grant read-only access to the regular chorister view plus full cash and attendance reports.
- [ ] Redesign the Administration dashboard as a complete, coherent interface.
- [ ] Review every new permission server-side and add negative authorization tests.
- Acceptance: Parent cannot mutate protected data; reports expose only the approved scope; admin dashboard is verified on phone and desktop.

## Phase 4 — remaining requirements and release readiness

### PR-15: Remaining requirements backlog
- [ ] Add birthdays to header notifications.
- [ ] Complete exportable PDF reports for events (cash PDF export is already marked done in `v2-requirements.md`; verify rather than rebuild).
- [ ] Add a Bible only after verifying public-domain status and redistribution rights for each language/source.
- [ ] Produce the user guide PDF with current screenshots after the interface work is stable.
- [ ] Resolve the remaining open requirements questions in `docs/v2-requirements.md` with the owner.
- Acceptance: each requirement is either implemented and tested, explicitly descoped by the owner, or documented with a reason.

### PR-16: Release candidate and production checklist
- [ ] Full backend and frontend test suites pass on the release commit.
- [ ] Manual end-to-end tests on real Android and iPhone devices against the real backend.
- [ ] Test offline roll call, intermittent network, video playback, payment flows, role boundaries and account lifecycle.
- [ ] Complete human review of migrations, authentication, permissions, cash and minors' data.
- [ ] Verify consent records, privacy notice, retention policy and legal review.
- [ ] Restore a backup successfully and record the evidence.
- [ ] Confirm CI green, no unresolved conflict markers, no known blocking defects and release notes complete.
- [ ] Deploy only after explicit owner approval using the manual Deploy web workflow.
- Acceptance: owner signs off the release checklist; deployment is a separate explicit action.

## Decisions and scope guards

- Cash alerts are implemented on `main`; true push notifications while the app is closed and low-balance alerts are not part of the confirmed current implementation.
- The AELF readings remain an external link; do not copy copyrighted Mass texts into the app without written permission.
- YouTube links are added/approved by the choir; do not add an unapproved automatic video/score aggregation dependency.
- Score links require an individually checked licence. Do not reintroduce a global allow-list of score domains unless the owner changes that decision.
- Do not use real photos of minors without documented guardian consent.
- Do not deploy or merge unrelated work as part of roadmap maintenance.
