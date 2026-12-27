# Interface review and work plan

Owner's brief: critique each screen as a demanding product designer would, then fix it. One pull request per screen.

## Shared acceptance criteria
- Works at 360 px wide, in light and dark themes, in French, English and Swahili.
- One primary action per screen; touch targets of 48 px (36 px for secondary selectors).
- No raw browser control where it reads as unfinished (file picker).
- JavaScript follows the MDN code style; comments explain why, in English.
- Interface text only through i18n keys; data only through `textContent` or properties.

## Profile (this pull request)
Problem: a flat form, visibility checkboxes detached from their fields, no photo.
Done:
- Read view first, edit on demand; facts grouped with their audience.
- Audience selector directly under each field.
- Photo in a lancet niche, golden-ratio crop, re-encoded on the phone (GPS data dropped), private by default.
- Birth date stays public: it is a rule of `v2-requirements.md`.

Human review needed: migration `0003_member_photo`, photos of minors, and the CSP now allowing `img-src data:`.

## Parents
Father and mother are two separate fields. The guardian stays on the administrative record, for consent.

## Attendance (this pull request)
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

## Next, in order
| Screen | Expected |
|---|---|
| Home | Next event, today's songs, birthdays, dues and announcements in a clear hierarchy |

Constraints found while planning:
- A browser cannot overwrite a file already in Downloads. The app can reuse the same file name and warn first; the browser decides whether to replace or number it.
- Embedding YouTube needs `frame-src https://www.youtube-nocookie.com` in the CSP, and a connection. Only videos the choir has checked should be linked.
