import { api, session } from "../core/api.js";
import { knowButton, scoreLink, toLearn } from "./learn.js";
import t, { language } from "../core/i18n.js";
import { PARTS, player, SEASONS, songList } from "./songList.js";
import { pageHero } from "../ui/pageHero.js";
import { showOnlineSongs } from "./onlineSongs.js";
import { button, el, errorText, field, form, show, showHome, tab } from "./auth.js";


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
  box.replaceChildren(el("h3", { textContent: t.homeSongOfDay }));
  if (!song) {
    box.append(el("p", { className: "home-song-empty", textContent: t.noSong }));
    return;
  }
  const detail = [t[`part_${song.mass_part}`], song.season && t[`season_${song.season}`]].filter(Boolean).join(" \u00B7 ");
  const play = () => showSong(song, showHome);
  box.append(
    el("strong", { textContent: song.title }),
    el("small", { textContent: detail }),
    el("div", { className: "song-actions" },
      ...(song.video_url ? [el("button", { type: "button", className: "song-play", ariaLabel: t.listen, textContent: "\u25B6\uFE0E", onclick: play })] : []),
      button(song.video_url ? t.listen : t.readWords, play, "secondary")),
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
    const at = new Date(next.starts_at);
    const part = (options) => at.toLocaleDateString(language, options);
    const details = document.querySelector("#tabs button:nth-child(3)");
    box.replaceChildren(
      el("div", { className: "upcoming" },
        el("div", { className: "when-tile" },
          el("small", { textContent: part({ weekday: "short" }) }),
          el("b", { textContent: at.getDate() }),
          el("small", { textContent: part({ month: "short" }) })),
        el("div", {},
          el("strong", { textContent: at.toLocaleTimeString(language, { hour: "2-digit", minute: "2-digit" }) }),
          el("small", { textContent: next.place || "" }))),
      // Only those who take the roll have a sheet to open.
      ...(session.get().user.permissions.includes("attendance.read") && details
        ? [button(`${t.seeDetail} \u203A`, () => details.click())] : []),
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
  const { nodes: [chips, search, part, results], render } = songList(() => load().songs, (song) => showSong(song, showSongs));
  const banner = pageHero("note", t.songs, t.songsMotto);
  const filters = el("div", { className: "page-side" }, search, chips, part,
    button(t.searchOnline, showOnlineSongs, "row"),
    ...(canEdit() ? [button(t.addSong, () => editSong())] : []));
  const study = () => toLearn(load(), (song) => showSong(song, showSongs));
  let learning = study();
  show(el("div", { className: "split-page" }, banner, learning, filters, results));
  refresh().then(() => {
    const fresh = study();
    learning.replaceWith(fresh);
    learning = fresh;
    render();
  });
}

function showSong(song, back) {
  show(
    el("h2", { textContent: song.title }),
    el("small", { textContent: [t[`part_${song.mass_part}`], t[`season_${song.season}`], song.key].filter(Boolean).join(", ") }),
    ...(song.video_url ? player(song.video_url, song.title) : []),
    ...scoreLink(song),
    knowButton(song),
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
      field("score_url", { type: "url", value: song?.score_url ?? "", maxLength: 300, placeholder: "https://" }),
      choice("score_licence", ["", "public_domain", "creative_commons", "permission"], "licence", song?.score_licence ?? ""),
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
