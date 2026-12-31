import { session } from "../core/api.js";
import t from "../core/i18n.js";
import { scoreHost } from "../core/scoreSource.js";
import { button, el } from "./auth.js";

// What each person already knows stays on their phone: it is a private study aid, not a mark.
function storageKey() {
  return `knownSongs:${session.get().user.id}`;
}

function known() {
  return new Set(JSON.parse(localStorage.getItem(storageKey())) ?? []);
}

export function knowButton(song) {
  const label = () => (known().has(song.id) ? t.knownSong : t.markKnown);
  const trigger = button(label(), () => {
    const set = known();
    if (!set.delete(song.id)) {
      set.add(song.id);
    }
    localStorage.setItem(storageKey(), JSON.stringify([...set]));
    trigger.textContent = label();
  }, "secondary");
  return trigger;
}

/** Songs of the coming rehearsals, with the ones still to learn first. */
export function toLearn({ songs, rehearsals }, open) {
  const planned = new Set(rehearsals.flatMap((rehearsal) => rehearsal.songs));
  const mine = known();
  const list = songs
    .filter((song) => planned.has(song.id))
    .sort((a, b) => Number(mine.has(a.id)) - Number(mine.has(b.id)));
  if (!list.length) {
    return el("div", { hidden: true });
  }
  const left = list.filter((song) => !mine.has(song.id)).length;
  return el("section", { className: "to-learn" },
    el("h3", { textContent: `${t.toLearn} (${left}/${list.length})` }),
    el("div", { className: "group" }, ...list.map((song) =>
      button(mine.has(song.id) ? `✓ ${song.title}` : song.title, () => open(song), "row"))));
}

// Scores live on the site that publishes them; the app keeps only the address and the licence.
export function scoreLink(song) {
  if (!song.score_url) {
    return [];
  }
  return [
    el("a", { className: "score", href: song.score_url, target: "_blank", rel: "noopener noreferrer",
      textContent: t.openScore }),
    el("small", { textContent: [scoreHost(song.score_url), `${t.licence} : ${t[`licence_${song.score_licence}`]}`].filter(Boolean).join(", ") }),
  ];
}
