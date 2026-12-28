import { api, session } from "../core/api.js";
import t, { language } from "../core/i18n.js";
import { player, SEASONS, songList } from "./songList.js";
import { season } from "../ui/liturgy.js";
import { carousel } from "./memory.js";
import { showOnlineSongs } from "./onlineSongs.js";
import { button, el, errorText, field, form, show, showHome, tab } from "./auth.js";

const PARTS = ["entrance", "kyrie", "gloria", "psalm", "alleluia", "offertory", "sanctus", "agnus", "communion", "thanksgiving", "sending", "other"];

const load = () => JSON.parse(localStorage.getItem("library")) ?? { songs: [], rehearsals: [] };
const canEdit = () => session.get().user.permissions.includes("songs.write");
const byMass = (a, b) => PARTS.indexOf(a.mass_part) - PARTS.indexOf(b.mass_part);

export function songOfDay() {
  const list = load().songs;
  if (!list.length) return null;
  return list[Math.floor(Date.now() / 86400000) % list.length];
}

function fillSongCard(box) {
  const song = songOfDay();
  box.replaceChildren();
  box.append(el("h3", { textContent: t.homeSongOfDay }));
  if (!song) {
    box.append(el("p", { className: "home-song-empty", textContent: t.noSong }));
    return box;
  }
  const glyph = el("span", { className: "song-glyph", ariaHidden: "true" });
  glyph.textContent = song.video_url ? "\u25B6" : "\u266A";
  const detail = [t[`part_${song.mass_part}`], song.season && t[`season_${song.season}`]].filter(Boolean).join(" \u00B7 ");
  box.append(
    el("div", { className: "song-lead" },
      glyph,
      el("div", { className: "song-info" },
        el("strong", { textContent: song.title }),
        el("small", { textContent: detail }))),
    button(t.open, () => showSong(song, showHome), "row"),
  );
}

export function songCard() {
  const box = el("section", { className: "home-song" });
  fillSongCard(box);
  // The first visit has no cache yet: draw again once the library arrives.
  refresh().then(() => fillSongCard(box));
  return box;
}

// Home asks for the library twice; both callers share one request.
let pending;
export const refresh = () => (pending ??= fetchLibrary().finally(() => { pending = undefined; }));

async function fetchLibrary() {
  const response = await api("library");
  if (response.ok) localStorage.setItem("library", JSON.stringify(response.data));
}

export function summary() {
  const box = el("div", { className: "summary" });
  const render = () => {
    const { songs, rehearsals } = load();
    const next = rehearsals[0];
    if (!next) {
      return box.replaceChildren(
        el("p", { textContent: t.noUpcoming }),
        button(t.homeExploreSongs, () => showSongs(), "row"),
      );
    }
    const chosen = songs.filter((s) => next.songs.includes(s.id)).sort(byMass);
    box.replaceChildren(
      el("div", { className: "upcoming" },
        el("div", { className: "date-tile" },
          el("b", { textContent: new Date(next.starts_at).getDate() }),
          el("span", { textContent: new Date(next.starts_at).toLocaleDateString(language, { month: "short" }) })),
        el("div", {},
          el("strong", { textContent: new Date(next.starts_at).toLocaleDateString(language, { weekday: "long" }) }),
          el("small", { textContent: [new Date(next.starts_at).toLocaleTimeString(language, { hour: "2-digit", minute: "2-digit" }), next.place].filter(Boolean).join(" \u00B7 ") }))),
      ...(chosen.length
        ? chosen.map((song) => button(`${t[`part_${song.mass_part}`]} \u00B7 ${song.title}`, () => showSong(song, showHome), "row"))
        : [el("p", { textContent: t.noChosenSongs })]),
      ...(canEdit() && songs.length ? [button(t.chooseSongs, () => showProgramme(next))] : []),
    );
  };
  render();
  refresh().then(render);
  return box;
}

export function showSongs() {
  tab("songs");
  const { nodes: [chips, search, results], render } = songList(() => load().songs, (song) => showSong(song, showSongs));
  const banner = el("header", { className: "page-banner" },
    el("h2", { textContent: t.songs }),
    el("p", { textContent: `${t.season} \u00B7 ${t[`season_${season()}`]}` }),
    carousel());
  const filters = el("div", { className: "page-side" }, search, chips,
    button(t.searchOnline, showOnlineSongs, "row"),
    ...(canEdit() ? [button(t.addSong, () => editSong())] : []));
  show(el("div", { className: "split-page" }, banner, filters, results));
  refresh().then(render);
}

function showSong(song, back) {
  show(
    el("h2", { textContent: song.title }),
    el("small", { textContent: [t[`part_${song.mass_part}`], t[`season_${song.season}`], song.key].filter(Boolean).join(", ") }),
    ...(song.video_url ? player(song.video_url, song.title) : []),
    ...(song.lyrics ? [el("article", { className: "paper lyrics", textContent: song.lyrics })] : []),
    ...(canEdit() ? [button(t.edit, () => editSong(song), "row")] : []),
    button(t.back, back, "link"),
  );
  scrollTo(0, 0);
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
      field("video_url", { type: "url", value: song?.video_url ?? "", maxLength: 300, placeholder: "https://youtu.be/\u2026" }),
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
    ...boxes.map(({ song, input }) => el("label", { className: "check" }, input, `${t[`part_${song.mass_part}`]} \u00B7 ${song.title}`)),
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
