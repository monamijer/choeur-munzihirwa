# Interface review and work plan

Owner's brief: critique each screen as a demanding product designer would, then fix it. One pull request per screen.

## Shared acceptance criteria
- Works at 360 px wide, in light and dark themes, in French, English and Swahili.
- One primary action per screen; touch targets of 48 px (36 px for secondary selectors).
- No raw browser control where it reads as unfinished (file picker).
- JavaScript follows the MDN code style; comments explain why, in English.
- Interface text only through i18n keys; data only through `textContent` or properties.

## Profile
Problem: a flat form, visibility checkboxes detached from their fields, no photo.
Done:
- Read view first, edit on demand; facts grouped with their audience.
- Audience selector directly under each field.
- Photo in a lancet niche, golden-ratio crop, re-encoded on the phone (GPS data dropped), private by default.
- Birth date stays public: it is a rule of `v2-requirements.md`.

Human review needed: migration `0003_member_photo`, photos of minors, and the CSP now allowing `img-src data:`.

## Parents
Father and mother are two separate fields. The guardian stays on the administrative record, for consent.

## Attendance
Problem: a single cycling button hid the choices; rows stacked without hierarchy.
Done: grouped rehearsal list, four live figures, a button that opens the members, and four radio
buttons per person (Present, Late, Absent, Excused) usable by keyboard and screen readers.

## Cash (pull request `feat/ui-cash`)
Problem: a tap downloaded a file without showing it; four stacked buttons of equal weight.
Done: Receive and Spend side by side; a Reports screen with a period choice and a paper preview;
a second download of the same file asks for a second tap. The preview is the same data as the PDF,
not a picture of it, because mobile browsers do not reliably display a PDF inside a page.

## Songs (pull request `feat/ui-songs`)
Problem: a bare list with two form controls, and no way to hear a song.
Done: season chips opening on the current season, readable rows, lyrics on a paper sheet, and
YouTube links. Nothing is stored or downloaded; YouTube is contacted only after a tap, through
`youtube-nocookie.com`. The choir adds the links: none is shipped with the app.
Human review needed: migration `songs/0002` and the new `frame-src` in the CSP.

## Current state
All five tabs are reviewed. The sections below are a history: later ones supersede earlier ones.
What comes next is in `handoff.md`.

Constraints found while planning:
- A browser cannot overwrite a file already in Downloads. The app can reuse the same file name and warn first; the browser decides whether to replace or number it.
- Embedding YouTube needs `frame-src https://www.youtube-nocookie.com` in the CSP, and a connection. Only videos the choir has checked should be linked.

## Stage 1–2 audit
- Consolidated semantic CSS tokens and removed duplicate `h3` / relative `node_modules` `@font-face` rules.
- Used active locale `t` for connection status in `main.js` and separated announcements on Home.

## Home redesign
Problem: the Home screen was a linear stack with no welcome, no hero, and no musical identity; the rehearsal section communicated absence; announcements looked administrative; the desktop layout was a narrow column.

Done:
- New `homeHero` (arch + glass + motto + greeting by time of day) on top of Home.
- Liturgical season and daily verse grouped in a gold-ruled `liturgy-card`.
- Next activity section with heading; empty state now invites exploring songs.
- `songCard` deterministic pick from the cached library with open-lyrics action.
- `homeAnnouncements` wrapper keeps admin actions discreet.
- Contribution status demoted to a thin row at the bottom.
- Desktop two-column grid from `52rem`.

Not done on purpose: no birthdays, no liturgical colour, no readings, no audio, no new dependency, no backend change.

## Home v2
Problem: announcements were rendered twice (summary() and homeAnnouncements()); the hero was clipped by the appbar; equal two-column grid left large voids; song block lacked musical presence.

Done:
- summary() no longer renders announcements; homeAnnouncements() is the single owner.
- Rehearsal empty state is one line plus an "Explorer les chants" button.
- Hero is a full-bleed wine-to-night band with the gold arch, under the appbar.
- 12-column desktop grid: liturgy 7, activity 5, song 5, community 7, dues full width as a hairline status bar.
- Announcements: date chip, discreet actions, local "Archiver / Restaurer" (localStorage archivedAnnouncements, no backend call), archived items collapsed under "Annonces archivées (n)".

Not done: no backend archive field (not in API contract); no invented events/birthdays/audio.

## Home v3
Problem: the 12-column desktop grid was declared on `body.signed main` with `#view { display: contents }`, so every signed-in tab (Chants, Presences, Caisse, Moi) became a grid board. Home needed a hero with real visual identity.

Done:
- Grid scoped to `.home-page` inside `#view`; other tabs return to the single column.
- Home hero: radial wine-to-night band, generated rose window (reused from `ui/hero.js`, not a photo), nave-arch pattern, motto "Unum cor, una vox." in large italic Garamond, greeting by time of day.
- Liturgy section as a gold-ruled card with the season label and the existing verse.
- Activity section with single heading; empty state invites exploring songs.
- Song discovery card from `songOfDay()`; no fake audio or score.
- Announcements: date chip, discreet admin actions, local archive/restore under a collapsible.
- Dues as a thin gold-ruled row.
- Desktop: hero full width, liturgy 7 / activity 5, song 5 / community 7, dues full width.

Not done: no fabricated data, no backend change, no new dependency.

## Home v4
Problem: desktop Home was constrained by main max-width 34rem; the hero was an abstract arch with no choir symbolism; the bottom tabs overlapped the last Home section on mobile.

Done:
- main widened to 76rem at >=52rem for Home only, via body[data-tab="home"] main; other tabs stay 34rem.
- Hero rebuilt: large centered rose window (roseWindow() from ui/hero.js) above the motto "Unum cor, una vox." in display Garamond, welcome line, and a gold CTA that opens Songs.
- Liturgy merged into one burgundy "page" with season label and the existing verse block.
- Song discovery presented as a proper card; activity card unchanged in content but composed with real date tile.
- Announcements keep the archive/restore flow; admin actions stay discreet.
- Dues as a thin gold-ruled status row.
- Mobile bottom fix: main padding-bottom 120px + safe-area; .update bottom 100px + safe-area; #tabs z-index 3.

Not done: no fabricated data, no backend change, no new dependency. Visual verification was not performed in this environment.

## Home v5
Problem: Home v4 build failed on a duplicate GREETING_KEYS in web/src/ui/hero.js, leaving a white screen; the desktop widening also depended on data-tab which never applied because the JS bundle was broken.

Done:
- hero.js rewritten to declare GREETING_KEYS once and export homeHero() with the rose window, motto, welcome line and gold CTA.
- style.css Home v4 block replaced by Home v5: main is widened at >=52rem only when .home-page is present (main:has(.home-page)), no data-tab dependency.
- Hero height uses padding + clamp-sized rose; mobile bottom padding 128px + safe-area, update banner at 108px + safe-area, tabs z-index 3.
- Desktop 12-col grid on .home-page: hero full width, liturgy 7 / activity 5, song 5 / community 7, dues full; at >=80rem liturgy 6 / activity 6, song 4 / community 8.

Note: main:has() requires Chrome 105+, Safari 15.4+, Firefox 121+. Older iOS falls back to the 34rem column on desktop only; mobile is unaffected.

## Home v6
Problem: rules from Home v2 to v5 overrode each other. On desktop the hero was boxed into a narrow column, the grid left voids and an empty dues heading showed.

Done:
- One Home style block; signed-in spacing rules kept.
- Desktop: editorial motto beside three lancets, rose window and candles; aligned cards for liturgy (wine), activity (parchment) and music (night blue).
- Mobile: lancets above the motto, compact song row.
- The dues block is hidden while its value is unknown; the app bar aligns with the content on desktop.

Checked in headless Chromium with mocked API data: 1440, 1280, 900, 390 and 360 px, dark and light, offline without cache, no horizontal overflow. Not checked: real phone, Safari, Firefox, real backend.

## Songs on desktop
Problem: a narrow phone column on wide screens; on a first visit the Home "song of the day" stayed empty.
Done: music banner, filter sidebar beside a card grid from 52rem; the song card redraws when the library arrives.

## Attendance on desktop
Problem: a narrow phone column on wide screens.
Done: shares the Songs layout (banner, side actions, card grid); two-column roll call from 52rem.

## App bar and presence list
Done: back chevron on sub-screens (it presses the screen's own back link), a bell listing announcements with an unread badge, and no Excel download on the presence list. The API endpoint is unchanged.

## Cash on desktop
Done: both Cash screens (treasurer and member) share the split layout, with the balance or dues status in the banner.

## Me
Done: identity banner, language choice at the side, personal screens as cards. Sub-screens followed, see below.

## Home announcements
Problem: empty on a first visit until Home was opened again. Done: the section redraws when the library arrives.

## Me sub-screens
Done: directory and login history use a banner and a card grid; the profile shows the portrait beside the facts. The edit form keeps its single column.

## Choir history
Done: a banner and two card lists (alb ceremonies, presidents) reached from Me. The administrator alone sees "Add a term" and "End the term", both plain forms with one primary action. The profile shows the alb date read-only with its audience selector; the staff member form has the date field. Checked at phone size; desktop and dark theme not re-checked.

## Settings and sign-in history
Done: the sign-in history moved from Me to Settings and is a compact table; the licence opens in its own
screen; the developer credit is a small footer line.

## Profile tab (second design)
Done: greeting card with two real figures (contribution status, saved songs), quick access, grouped entries and
sign out inside the screen.

## Choir history editor and Songs carousel
Done: story and photo editor in Settings, reading section in Choir history, photo carousel in the Songs banner.

## Feel pass (28 December evening)
- Me: row with picture, name and role, then three groups of rows. Removed the wine card, the motto, the two figures and the quick access block.
- Loading: ring only, no text. Checked with the network cut.
- Songs: card = 16:9 picture, two-line title, part and season, two-line excerpt of the words. One column on phones, auto-fill grid from 40 rem.
- Attendance: 44 px state columns, names wrap instead of being cut, avatars removed from tables to give names room. Sticky head under the app bar.
- Still to check: dark theme of the tables, desktop width of the roll call (46 rem), real YouTube pictures.

## Cash dashboard (from the owner's reference picture)
Done: banner (with a carousel photo when there is one), balance and the month's totals, actions, operations
table with their status, late payers table, report shortcuts. The member screen uses the same language.
No backend change: the month totals come from the existing cash report.

## Mock-up pass (owner pictures)
A shared banner (icon, title, motto, drawn windows or a carousel photo) on Cash, Attendance, Presence list,
Songs and Me; tabs in the app bar from 62 rem. Phone layouts follow the mock-ups. Not reproduced, for lack of
data: confirmation of a rehearsal, activity and period filters, song categories. The roll call sheet is unchanged.

## Carousel placement
Done: on Home, Songs, Attendance and Presence list the carousel is a sibling of the drawn banner (beside it on
wide screens, under it on phones). Without photos the banner keeps the full width. Home design still to come.

## Navigation
Back goes up one level, then Home, then out. Reload keeps the tab. Hash `#tab` is the only route; sub-screens are not addressable yet.

## Photos in the windows
Done: photos replace the drawing inside the banner, every 3 seconds, on all screens. Replaces the side-by-side version.

## Secondary screens (owner mock-up)
Done: Members, Accounts to validate, Members and roles (tabs Members and Roles), Settings and a new About
screen. The mock-up's "Teams" tab has no data in the app and was left out.

## Home (owner picture)
Done: banner with the full choir name and the rotating photo, liturgical season with its cross, next rehearsal,
song of the day, recent announcements, community card and the verse. Birthdays and dues stay below.
The full name shows in the app bar from 80 rem; narrower screens keep "Chœur Munzihirwa".

## Notifications, messages and menu (owner picture)
Done: the bell opens a Notifications page (filters, read state, five per page), a separate Messages page, and a
three-dot menu with icons. The picture's per-message detail text and system alerts beyond ours do not exist.

## Ceremonies and terms
Done: "Record an alb ceremony" (date, search, select all, count), a ceremony screen (change date, remove with a two-tap confirmation) and a prefilled form to correct a term. Controls appear only for the roles that hold the right. Checked at phone size; desktop and dark theme not re-checked.

## Administration
A banner, a "To do" panel that lists only what is above zero, four stat cards (two columns on a phone, four from 43.75 rem), a 7-day bar chart, the five latest actions, then tiles to the journals. Journals reuse the log table, with a filter and a "Show more" button. Checked at phone size; desktop and dark theme not re-checked.

## Archive and trash
Two plain list rows inside Administration. Each item has one "Restore" button and, in the trash, the day it will be erased. An empty list says so in one sentence. Checked at phone size; desktop and dark theme not re-checked.

## Liturgy block on Home
Under the season: a coloured dot with the colour of the day, then one link to the day's readings. Dots are drawn, not images, so they follow both themes. Checked at phone size in French; English and Swahili strings are shown but not looked at on screen.

## Choir history
A banner, then three tabs (story, alb ceremonies, presidents). Ceremonies and presidents share one vertical line with a card per moment; ceremonies are grouped by year, the running president is outlined. Checked at phone size in French as the administrator; English, Swahili, dark theme and desktop not checked.

## Presence list by period
A banner, then a gold selector ("This month", "This year", then one button per earlier year), the dates and the number of rehearsals in muted text, the three counters, the search field and the table. Picking a period reloads the same screen in place. Checked at phone size in French as the Parent; English and Swahili strings are not re-checked, and there is no earlier year to try yet.
