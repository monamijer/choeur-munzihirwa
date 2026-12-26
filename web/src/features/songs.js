import { api, session } from "../core/api.js";
import t, { language } from "../core/i18n.js";
import { announcementList } from "./announcements.js";
import { button, el, errorText, field, form, show, showHome, tab } from "./auth.js";

const SEASONS = ["any", "advent", "christmas", "lent", "easter", "ordinary"];
const PARTS = ["entrance", "kyrie", "gloria", "psalm", "alleluia", "offertory", "sanctus", "agnus", "communion", "thanksgiving", "sending", "other"];

// Songs are not personal data: they stay on the phone for offline use.
const load = () => JSON.parse(localStorage.getItem("library")) ?? { songs: [], rehearsals: [] };
const canEdit = () => session.get().user.permissions.includes("songs.write");
const when = (r) => new Date(r.starts_at).toLocaleString(language, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const byMass = (a, b) => PARTS.indexOf(a.mass_part) - PARTS.indexOf(b.mass_part);

async function refresh() {
  const response = await api("library");
  if (response.ok) localStorage.setItem("library", JSON.stringify(response.data));
}

export function summary() {
  const box = el("div", { className: "summary" });
  const render = () => {
    const { songs, rehearsals } = load();
    const next = rehearsals[0];
    const news = announcementList(load().announcements);
    if (!next) return box.replaceChildren(el("p", { textContent: t.noUpcoming }), ...news);
    const chosen = songs.filter((s) => next.songs.includes(s.id)).sort(byMass);
    box.replaceChildren(
      el("h3", { textContent: t.nextRehearsal }),
      el("div", { className: "upcoming" },
        el("div", { className: "date-tile" },
          el("b", { textContent: new Date(next.starts_at).getDate() }),
          el("span", { textContent: new Date(next.starts_at).toLocaleDateString(language, { month: "short" }) })),
        el("div", {},
          el("strong", { textContent: new Date(next.starts_at).toLocaleDateString(language, { weekday: "long" }) }),
          el("small", { textContent: [new Date(next.starts_at).toLocaleTimeString(language, { hour: "2-digit", minute: "2-digit" }), next.place].filter(Boolean).join(" · ") }))),
      ...chosen.map((song) => button(`${t[`part_${song.mass_part}`]} · ${song.title}`, () => showSong(song, showHome), "row")),
      ...(canEdit() && songs.length ? [button(t.chooseSongs, () => showProgramme(next))] : []),
      ...news,
    );
  };
  render();
  refresh().then(render);
  return box;
}

export function showSongs() {
  tab("songs");
  const list = el("ul");
  const search = el("input", { type: "search", placeholder: t.searchSong, ariaLabel: t.searchSong });
  const season = el("select", { ariaLabel: t.season }, ...SEASONS.map((v) => el("option", { value: v, textContent: t[`season_${v}`] })));
  const render = () => {
    const found = load().songs.filter((s) => s.title.toLowerCase().includes(search.value.toLowerCase())
      && (season.value === "any" || [season.value, "any"].includes(s.season)));
    list.replaceChildren(...found.map((song) => el("li", {},
      el("span", {}, el("strong", { textContent: song.title }), el("small", { textContent: t[`part_${song.mass_part}`] })),
      button(t.open, () => showSong(song, showSongs)))));
  };
  search.oninput = season.onchange = render;
  show(el("h2", { textContent: t.songs }), ...(canEdit() ? [button(t.addSong, () => editSong())] : []),
    search, season, list);
  render();
  refresh().then(render);
}

function showSong(song, back) {
  show(
    el("h2", { textContent: song.title }),
    el("p", { textContent: [t[`part_${song.mass_part}`], song.key].filter(Boolean).join(" · ") }),
    el("p", { className: "lyrics", textContent: song.lyrics }),
    ...(canEdit() ? [button(t.edit, () => editSong(song))] : []),
    button(t.back, back, "link"),
  );
}

function choice(name, values, prefix, selected) {
  return el("label", {}, t[name], el("select", { name },
    ...values.map((v) => el("option", { value: v, textContent: t[`${prefix}_${v}`], selected: v === selected }))));
}

function editSong(song) {
  const done = async () => { await refresh(); showSongs(); };
  const remove = button(t.remove, async () => {
    if (remove.textContent !== t.confirmRemove) { remove.textContent = t.confirmRemove; return; }
    if ((await api(`songs/${song.id}`, {}, "DELETE")).ok) done();
  }, "link");
  show(
    form(song ? song.title : t.addSong, [
      field("songTitle", { name: "title", value: song?.title ?? "", required: true, maxLength: 120 }),
      choice("mass_part", PARTS, "part", song?.mass_part ?? "other"),
      choice("season", SEASONS, "season", song?.season ?? "any"),
      field("key", { value: song?.key ?? "", maxLength: 20 }),
      el("label", {}, t.lyrics, el("textarea", { name: "lyrics", rows: 12, maxLength: 8000, value: song?.lyrics ?? "" })),
    ], t.save, async (values) => {
      const response = await api(song ? `songs/${song.id}` : "songs", values, song ? "PATCH" : "POST");
      if (!response.ok) return response;
      await done();
    }),
    ...(song ? [remove] : []),
    button(t.back, showSongs, "link"),
  );
}

function showProgramme(rehearsal) {
  const boxes = [...load().songs].sort(byMass).map((song) => ({
    song, input: el("input", { type: "checkbox", checked: rehearsal.songs.includes(song.id) }),
  }));
  const message = el("p", { className: "error", role: "alert" });
  show(
    el("h2", { textContent: t.chooseSongs }),
    ...boxes.map(({ song, input }) => el("label", { className: "check" }, input, `${t[`part_${song.mass_part}`]} · ${song.title}`)),
    message,
    button(t.save, async () => {
      const songs = boxes.filter((b) => b.input.checked).map((b) => b.song.id);
      const response = await api("programme", { rehearsal: rehearsal.id, songs });
      if (!response.ok) { message.textContent = errorText(response); return; }
      await refresh();
      showHome();
    }),
    button(t.back, showHome, "link"),
  );
}
