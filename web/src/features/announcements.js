import { showMessages } from "./inbox.js";
import { api, session } from "../core/api.js";
import t, { language } from "../core/i18n.js";
import { button, el, field, form, show, showHome } from "./auth.js";
import { refresh } from "./songs.js";

const canPublish = () => session.get().user.permissions.includes("announcements.write");

async function share(body, trigger) {
  try {
    if (navigator.share) await navigator.share({ text: body });
    else {
      await navigator.clipboard.writeText(body);
      trigger.textContent = t.copied;
    }
  } catch {
  }
}

export function publish() {
  show(
    form(t.newAnnouncement, [
      el("label", {}, t.message, el("textarea", { name: "body", rows: 6, maxLength: 1000, required: true })),
      el("label", {}, t.audience, el("select", { name: "audience" },
        el("option", { value: "", textContent: t.wholeChoir }),
        ...["soprano", "alto", "tenor", "bass"].map((voice) => el("option", { value: voice, textContent: t[`voice_${voice}`] })))),
    ], t.publish, async (values) => {
      const response = await api("announcements", values);
      if (!response.ok) return response;
      await refresh();
      showMessages();
    }),
    button(t.back, showHome, "link"),
  );
}

export function announcementList(items = []) {
  const cards = items.slice(0, 3).map((item) => {
    const actions = [];
    if (canPublish()) {
      const send = button(t.share, () => share(item.body, send), "link");
      const remove = button(t.remove, async () => {
        if (remove.textContent !== t.confirmRemove) { remove.textContent = t.confirmRemove; return; }
        if ((await api(`announcements/${item.id}`, {}, "DELETE")).ok) showHome();
      }, "link");
      actions.push(el("div", {}, send, remove));
    }
    return el("article", {}, el("small", { textContent: new Date(item.created_at).toLocaleDateString(language) }),
      el("p", { textContent: item.body }), ...actions);
  });
  return [...(canPublish() ? [button(t.newAnnouncement, publish, "row")] : []), ...cards];
}

const ARCHIVED = "archivedAnnouncements";
const archivedIds = () => JSON.parse(localStorage.getItem(ARCHIVED) ?? "[]");
const setArchived = (ids) => localStorage.setItem(ARCHIVED, JSON.stringify(ids));
const toggleArchive = (id) => {
  const ids = archivedIds();
  setArchived(ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
};

export function homeAnnouncements() {
  const box = el("section", { className: "home-community" });
  fillAnnouncements(box);
  // The first visit has no cache yet: draw again once the library arrives.
  refresh().then(() => fillAnnouncements(box));
  return box;
}

function fillAnnouncements(box) {
  const items = JSON.parse(localStorage.getItem("library") ?? "{\"songs\":[]}").announcements ?? [];
  const archived = archivedIds();
  // Older than a month goes to the archive by itself.
  const isOld = (item) => Date.now() - new Date(item.created_at) > 30 * 86400000;
  const inArchive = (item) => isOld(item) || archived.includes(item.id);
  const active = items.filter((item) => !inArchive(item));
  const hidden = items.filter(inArchive);
  box.replaceChildren();
  box.append(el("h3", { textContent: t.homeCommunity }));

  const card = (item, isArchived) => {
    const actions = el("div", { className: "ann-actions" });
    if (canPublish()) {
      actions.append(button(t.share, () => share(item.body, actions.firstChild), "link"));
      const remove = button(t.remove, async () => {
        if (remove.textContent !== t.confirmRemove) { remove.textContent = t.confirmRemove; return; }
        if ((await api(`announcements/${item.id}`, {}, "DELETE")).ok) showHome();
      }, "link");
      const archive = button(isArchived ? t.restore : t.archive, () => {
        toggleArchive(item.id);
        fillAnnouncements(box);
      }, "link");
      actions.append(remove);
      if (!isOld(item)) {
        actions.append(archive);
      }
    }
    return el("article", { className: isArchived ? "ann archived" : "ann" },
      el("small", { className: "ann-date", textContent: new Date(item.created_at).toLocaleDateString(language) }),
      el("p", { textContent: item.body }),
      actions);
  };

  if (canPublish()) box.append(button(t.newAnnouncement, publish, "row"));
  if (!active.length && !hidden.length) {
    box.append(el("p", { textContent: t.noAnnouncement }));
    return;
  }
  // Two on the screen; "see all" shows the others in place.
  const cards = active.map((item, index) => Object.assign(card(item, false), { hidden: index >= 2 }));
  box.append(...cards);
  box.append(button(`${t.seeAll} \u203A`, () => showMessages(), "link"));
  if (hidden.length) {
    const details = el("details", { className: "archived-list" });
    details.append(el("summary", { textContent: `${t.archived} (${hidden.length})` }));
    hidden.forEach((item) => details.append(card(item, true)));
    box.append(details);
  }
}
