import { api, session } from "../core/api.js";
import t from "../core/i18n.js";
import { player } from "./songList.js";
import { refreshSaved, saved, toggle } from "./savedSongs.js";
import { showPrivacy, youtubeLinks } from "./privacy.js";
import { showSongs } from "./songs.js";
import { button, el, errorText, show, tab } from "./auth.js";

// One agreement per account and per phone, asked before any YouTube feature.
const consentKey = () => `youtubeConsent:${session.get().user.id}`;

function askConsent() {
  show(
    el("h2", { textContent: t.searchOnline }),
    el("p", { textContent: t.youtubeConsent }),
    youtubeLinks(),
    button(t.privacyTitle, () => showPrivacy(showOnlineSongs), "link"),
    button(t.accept, () => {
      localStorage.setItem(consentKey(), new Date().toISOString());
      showOnlineSongs();
    }),
    button(t.back, showSongs, "link"),
  );
}

function card(song, changed) {
  const stage = el("div");
  const title = song.title ?? t.savedVideo;
  const isSaved = saved().some((item) => item.video_url === song.video_url);
  const watch = button(
    t.watch,
    () => {
      stage.replaceChildren(...player(song.video_url, title));
      watch.hidden = true;
    },
    "link",
  );
  const keep = button(
    isSaved ? t.removeSaved : t.saveSong,
    () => {
      toggle(song);
      changed();
    },
    "link",
  );
  const actions = el("div", {}, watch, keep);
  if (song.title && session.get().user.permissions.includes("songs.write")) {
    // Saved songs from before have no channel id, so there is nothing to approve.
    if (song.channel_id) {
      const trust = button(song.approved ? t.untrustChannel : t.trustChannel, async () => {
        const body = { channel_id: song.channel_id, title: song.channel, approved: !song.approved };
        const response = await api("library/channels", body);
        if (response.ok) {
          song.approved = body.approved;
          changed();
        } else {
          trust.textContent = errorText(response);
        }
      }, "link");
      actions.append(trust);
    }
    const add = button(
      t.addToRepertoire,
      async () => {
        add.disabled = true;
        const body = { title: song.title.slice(0, 120), video_url: song.video_url };
        const response = await api("songs", body);
        add.textContent = response.ok ? t.added : errorText(response);
      },
      "link",
    );
    actions.append(add);
  }
  return el(
    "article",
    {},
    el("strong", { textContent: title }),
    el("small", { textContent: song.channel ?? "" }),
    stage,
    actions,
  );
}

export function showOnlineSongs() {
  tab("songs");
  if (!localStorage.getItem(consentKey())) {
    askConsent();
    return;
  }
  let results = [];
  const found = el("div", { className: "summary" });
  const kept = el("div", { className: "summary" });
  const message = el("p", { role: "status" });
  const input = el("input", {
    type: "search",
    required: true,
    minLength: 3,
    maxLength: 80,
    placeholder: t.searchOnlineHint,
    ariaLabel: t.searchOnline,
  });
  const kind = el(
    "select",
    { ariaLabel: t.searchKind },
    el("option", { value: "song", textContent: t.kindSong }),
    el("option", { value: "concert", textContent: t.kindConcert }),
  );

  function render() {
    found.replaceChildren(...results.map((song) => card(song, render)));
    const list = saved();
    kept.replaceChildren(
      ...(list.length ? list.map((song) => card(song, render)) : [el("p", { textContent: t.nothingSaved })]),
    );
  }

  const search = el(
    "form",
    {
      async onsubmit(event) {
        event.preventDefault();
        message.textContent = t.searching;
        const query = new URLSearchParams({ q: input.value, kind: kind.value });
        const response = await api(`library/search?${query}`);
        results = response.ok ? response.data : [];
        if (response.ok) {
          message.textContent = results.length ? "" : t.noApprovedResult;
        } else {
          message.textContent = errorText(response);
        }
        render();
      },
    },
    input,
    kind,
    el("button", { textContent: t.searchAction }),
  );

  show(
    el("h2", { textContent: t.searchOnline }),
    search,
    button(t.privacyTitle, () => showPrivacy(showOnlineSongs), "link"),
    youtubeLinks(),
    message,
    found,
    el("h3", { textContent: t.mySongs }),
    kept,
    button(t.back, showSongs, "link"),
  );
  render();
  refreshSaved().then((changed) => changed && render());
}
