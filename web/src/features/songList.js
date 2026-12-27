import t, { language } from "../core/i18n.js";
import { season as currentSeason } from "../ui/liturgy.js";
import { button, el } from "./auth.js";

export const SEASONS = ["any", "advent", "christmas", "lent", "easter", "ordinary"];

function songRow(song, open) {
  const row = button("", () => open(song), "row song");
  const glyph = el("span", { className: song.video_url ? "glyph video" : "glyph", ariaHidden: "true" });
  glyph.textContent = song.video_url ? "▶" : "♪";
  const detail = [t[`part_${song.mass_part}`], song.video_url && t.hasVideo].filter(Boolean).join(", ");
  row.append(
    glyph,
    el("span", { className: "what" }, el("strong", { textContent: song.title }), el("small", { textContent: detail })),
  );
  return row;
}

// Season chips open on today's season; songs for every season always show.
export function songList(songs, open) {
  let selected = currentSeason();
  const results = el("div");
  const search = el("input", { type: "search", placeholder: t.searchSong, ariaLabel: t.searchSong });

  function render() {
    const query = search.value.toLocaleLowerCase(language);
    const found = songs().filter(
      (song) =>
        song.title.toLocaleLowerCase(language).includes(query) &&
        (selected === "any" || song.season === selected || song.season === "any"),
    );
    results.replaceChildren(
      found.length
        ? el("div", { className: "group" }, ...found.map((song) => songRow(song, open)))
        : el("p", { textContent: t.noSong }),
    );
  }

  const chips = el(
    "div",
    { className: "chips", role: "radiogroup", ariaLabel: t.season },
    ...SEASONS.map((name) => {
      const radio = el("input", { type: "radio", name: "season", checked: name === selected });
      radio.onchange = () => {
        selected = name;
        render();
      };
      return el("label", {}, radio, el("span", { textContent: t[`season_${name}`] }));
    }),
  );
  search.oninput = render;
  render();
  return { nodes: [chips, search, results], render };
}

// Nothing is requested from YouTube until the person asks to watch.
export function player(link, title) {
  const id = new URL(link).searchParams.get("v");
  const stage = el("div", { className: "player" });
  const play = button(t.watch, () => {
    if (!navigator.onLine) {
      play.textContent = t.offline;
      return;
    }
    stage.replaceChildren(
      el("iframe", {
        src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&playsinline=1`,
        title,
        allow: "autoplay; encrypted-media; picture-in-picture; fullscreen",
        referrerPolicy: "strict-origin-when-cross-origin",
      }),
    );
  });
  stage.append(play);
  const outside = el("a", { href: link, target: "_blank", rel: "noopener noreferrer", textContent: t.openYoutube });
  return [stage, outside];
}
