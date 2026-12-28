import { api } from "../core/api.js";
import t, { language } from "../core/i18n.js";
import { avatar, el } from "./auth.js";

const DAY = 86400000;

// Days until the next anniversary of an ISO date; 0 means today.
function daysUntil(iso) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const [, month, date] = iso.split("-").map(Number);
  let next = new Date(today.getFullYear(), month - 1, date);
  if (next < today) {
    next = new Date(today.getFullYear() + 1, month - 1, date);
  }
  return Math.round((next - today) / DAY);
}

// Birthdays of the coming week, hidden when there are none. Not stored: they concern minors.
export function birthdays() {
  const box = el("section", { className: "home-birthdays", hidden: true });
  api("choir", undefined, "GET", { quiet: true }).then(({ ok, data }) => {
    const soon = ok ? data.filter((member) => member.birth_date && daysUntil(member.birth_date) <= 7) : [];
    if (!soon.length) {
      return;
    }
    soon.sort((a, b) => daysUntil(a.birth_date) - daysUntil(b.birth_date));
    const rows = soon.map((member) => {
      const days = daysUntil(member.birth_date);
      const when = days
        ? new Date(Date.now() + days * DAY).toLocaleDateString(language, { weekday: "long", day: "numeric" })
        : t.today;
      return el(
        "li",
        {},
        avatar(member.full_name),
        el("span", {}, el("strong", { textContent: member.full_name }), el("small", { textContent: when })),
      );
    });
    box.replaceChildren(el("h3", { textContent: t.birthdays }), el("ul", {}, ...rows));
    box.hidden = false;
  });
  return box;
}
