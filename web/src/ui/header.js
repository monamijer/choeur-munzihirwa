import t, { language } from "../core/i18n.js";
import { closeMenu } from "./menu.js";

const SEEN = "noticesSeen";

const announcements = () => JSON.parse(localStorage.getItem("library"))?.announcements ?? [];

function iconButton(id, label, d) {
  const button = Object.assign(document.createElement("button"), { type: "button", id });
  button.setAttribute("aria-label", label);
  button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`; // Static markup only.
  return button;
}

/** Adds a back chevron and a notification bell to the app bar. */
export function initHeader() {
  const bar = document.querySelector("#appbar");
  const view = document.querySelector("#view");
  const back = iconButton("back", t.back, "M15 4l-8 8 8 8");
  const bell = iconButton("bell", t.notifications, "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4");
  const badge = Object.assign(document.createElement("span"), { className: "badge" });
  const panel = Object.assign(document.createElement("div"), { id: "notices", hidden: true });
  bell.append(badge);
  bell.setAttribute("aria-expanded", "false");
  bar.prepend(back);
  document.querySelector("#more").before(bell);
  bar.append(panel);

  const close = () => {
    panel.hidden = true;
    bell.setAttribute("aria-expanded", "false");
  };
  const unseen = () => announcements().filter((item) => item.created_at > (localStorage.getItem(SEEN) ?? "")).length;

  // Each screen already has its own "back" link: the chevron presses it.
  let target;
  function update() {
    target = [...view.querySelectorAll("button.link")].find((button) => button.textContent === t.back);
    target?.classList.add("back-link");
    back.hidden = !target;
    const count = unseen();
    badge.textContent = count || "";
    badge.hidden = !count;
  }

  back.onclick = () => target?.click();
  bell.onclick = () => {
    if (!panel.hidden) return close();
    closeMenu();
    const items = announcements();
    panel.replaceChildren(...items.slice(0, 5).map((item) => {
      const card = document.createElement("article");
      card.append(
        Object.assign(document.createElement("small"), { textContent: new Date(item.created_at).toLocaleDateString(language) }),
        Object.assign(document.createElement("p"), { textContent: item.body }),
      );
      return card;
    }));
    if (!items.length) panel.append(Object.assign(document.createElement("p"), { textContent: t.noAnnouncement }));
    const latest = items.map((item) => item.created_at).sort().at(-1);
    if (latest) localStorage.setItem(SEEN, latest);
    panel.hidden = false;
    bell.setAttribute("aria-expanded", "true");
    update();
  };
  document.addEventListener("click", (event) => { if (!event.target.closest("#bell, #notices")) close(); });
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") close(); });
  new MutationObserver(update).observe(view, { childList: true, subtree: true });
  update();
}
