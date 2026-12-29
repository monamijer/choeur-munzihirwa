import t, { language } from "../core/i18n.js";
import { season as currentSeason } from "../ui/liturgy.js";
import { button, el } from "./auth.js";

export const SEASONS = ["any", "advent", "christmas", "lent", "easter", "ordinary"];

function videoId(link) {
  try {
    return new URL(link).searchParams.get("v");
  } catch {
    return null;
  }
}

// The picture comes from YouTube while online; a plain panel with the play mark stands in until then
function thumbnail(song) {
  const frame = el("span", { className: "thumb" }, el("i", { ariaHidden: "true" }));
  const id = song.video_url && videoId(song.video_url);
  if (id) {
    const picture = el("img", {
      src: `https://i.ytimg.com/vi/${encodeURIComponent(id)}/mqdefault.jpg`,
      alt: "",
      loading: "lazy",
      referrerPolicy: "no-referrer",
    });
    picture.onerror = () => picture.remove();
    frame.prepend(picture);
  }
  return frame;
}

// A card as on YouTube: the picture across the full width, then the title and a short description
function songRow(song, open) {
  const detail = [t[`part_${song.mass_part}`], song.season && song.season !== "any" && t[`season_${song.season}`]]
    .filter(Boolean)
    .join(" · ");
  return el(
    "button",
    { type: "button", className: "video-card", onclick: () => open(song) },
    thumbnail(song),
    el(
      "span",
      { className: "what" },
      el("strong", { textContent: song.title }),
      el("small", { textContent: detail }),
      ...(song.lyrics ? [el("span", { className: "blurb", textContent: song.lyrics.replace(/\s+/g, " ") })] : []),
      // Signs of what the card opens; the whole card stays the single button.
      el("span", { className: "pills" },
        ...(song.lyrics ? [el("span", { textContent: t.readWords })] : []),
        ...(song.video_url ? [el("span", { textContent: `\u25B6\uFE0E ${t.listen}` })] : [])),
    ),
  );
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
        ? el("div", { className: "videos" }, ...found.map((song) => songRow(song, open)))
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

  function launch() {
    stage.replaceChildren(
      el("iframe", {
        src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&playsinline=1`,
        title,
        allow: "autoplay; encrypted-media; picture-in-picture; fullscreen",
        referrerPolicy: "strict-origin-when-cross-origin",
      }),
    );
  }

  const play = button(t.watch, () => {
    if (navigator.onLine) {
      launch();
      return;
    }
    // Like a story waiting for the network: the ring turns and the video starts by itself
    stage.replaceChildren(el("span", { className: "ring" }));
    addEventListener("online", launch, { once: true });
  });
  stage.append(play);
  const outside = el("a", { href: link, target: "_blank", rel: "noopener noreferrer", textContent: t.openYoutube });
  return [stage, outside];
}
