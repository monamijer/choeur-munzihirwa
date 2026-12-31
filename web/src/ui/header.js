import t from "../core/i18n.js";
import { refreshNotifications, showNotifications, unreadCount } from "../features/inbox.js";
import { closeMenu } from "./menu.js";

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
  bell.append(badge);
  bar.prepend(back);
  document.querySelector("#more").before(bell);

  // Each screen already has its own "back" link: the chevron presses it.
  let target;
  function update() {
    target = [...view.querySelectorAll("button.link")].find((button) => button.textContent === t.back);
    target?.classList.add("back-link");
    back.hidden = !target;
    const count = unreadCount();
    badge.textContent = count || "";
    badge.hidden = !count;
  }

  back.onclick = () => target?.click();
  bell.onclick = () => {
    closeMenu();
    showNotifications();
  };
  // Alerts are asked for when the person moves in the app, at most once a minute.
  let asked = 0;
  view.addEventListener("click", () => sync(), true);
  function sync() {
    if (Date.now() - asked < 60000) return;
    asked = Date.now();
    refreshNotifications().then((changed) => changed && update());
  }
  setTimeout(sync, 1500);
  // Coming back to the app is the moment to look for news
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      asked = 0;
      sync();
    }
  });
  document.querySelector("#tabs").addEventListener("click", () => sync());
  new MutationObserver(update).observe(view, { childList: true, subtree: true });
  update();
}
