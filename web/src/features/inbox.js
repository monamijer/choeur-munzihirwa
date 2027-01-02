// Notifications (automatic alerts), Messages (written by the staff) and the short help screen.
import { showChoir } from "./profile.js";
import { api, session } from "../core/api.js";
import { isOld } from "../core/archive.js";
import t, { language } from "../core/i18n.js";
import { pageHero } from "../ui/pageHero.js";
import { publish } from "./announcements.js";
import { button, el, errorText, openTab, show, tab } from "./auth.js";
import { showDues } from "./cash.js";
import { showProfile } from "./profile.js";
import { refresh } from "./songs.js";

const CACHE = "notifications";
const QUEUE = "notificationsRead"; // Read offline, still to be told to the server.
const PAGE = 5;

export const notifications = () => JSON.parse(localStorage.getItem(CACHE)) ?? [];
const queued = () => JSON.parse(localStorage.getItem(QUEUE)) ?? [];
export const unreadCount = () => notifications().filter((item) => !item.read).length;

export function forgetInbox() {
  localStorage.removeItem(CACHE);
  localStorage.removeItem(QUEUE);
}

async function flush() {
  const ids = queued().slice(0, 50);
  if (ids.length && (await api("notifications/read", { ids }, "POST", { quiet: true })).ok) {
    localStorage.setItem(QUEUE, JSON.stringify(queued().filter((id) => !ids.includes(id))));
  }
}

export async function refreshNotifications() {
  if (!session.get()) return false;
  await flush();
  const response = await api("notifications", undefined, "GET", { quiet: true });
  if (!response.ok) return false;
  const pending = new Set(queued());
  localStorage.setItem(CACHE, JSON.stringify(response.data.map((n) => ({ ...n, read: n.read || pending.has(n.id) }))));
  return true;
}

function markRead(ids) {
  localStorage.setItem(CACHE, JSON.stringify(notifications().map((n) => (ids.includes(n.id) ? { ...n, read: true } : n))));
  localStorage.setItem(QUEUE, JSON.stringify([...new Set([...queued(), ...ids])]));
  flush();
}

// Each kind: its filter, its sign and the screen it opens.
const can = (name) => session.get().user.permissions?.includes(name);
const rehearsal = () => openTab(can("attendance.read") ? "attendance" : "home");
const KINDS = {
  birthday: ["events", "\u{1F382}", () => showChoir()],
  rehearsal: ["events", "\u{1F4C5}", rehearsal],
  attendance: ["events", "\u2611\uFE0F", rehearsal],
  roll_call: ["events", "\u23F0", rehearsal],
  roll_goal: ["events", "\u{1F3AF}", rehearsal],
  presence_count: ["events", "\u{1F465}", rehearsal],
  payment_declared: ["payments", "\u{1F4B0}", () => openTab("cash")],
  payment_in: ["payments", "\u{1F4B0}", () => openTab("cash")],
  payment_out: ["payments", "\u{1F4B8}", () => openTab("cash")],
  payment_approved: ["payments", "\u{1F4B0}", () => showDues()],
  payment_rejected: ["payments", "\u{1F4B0}", () => showDues()],
  message: ["messages", "\u{1F4E2}", () => showMessages()],
  song: ["system", "\u{1F3B5}", () => openTab("songs")],
  account_approved: ["system", "\u{1F464}", () => showProfile()],
  feedback: ["system", "\u{1F4AC}", () => showHelp()],
};
const FILTERS = ["all", "unread", "events", "payments", "messages", "system"];
const matches = (item, filter) =>
  filter === "all" || (filter === "unread" ? !item.read : KINDS[item.kind]?.[0] === filter);

function describe({ kind, detail }) {
  if (kind === "roll_goal") {
    const [attended, required] = detail.split("/");
    return t.weekRolls.replace("{a}", attended).replace("{r}", required);
  }
  if (kind === "presence_count") return Number(detail) === 1 ? t.presentOne : t.presentMany.replace("{n}", detail);
  if (kind === "rehearsal" || kind === "roll_call") return new Date(detail).toLocaleString(language, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
  if (kind === "attendance") return t[`mark_${detail}`];
  if (kind.startsWith("payment_")) return `${Number(detail).toLocaleString(language)} FC`;
  if (kind === "account_approved") return t.alert_account_text;
  return detail;
}

const when = (iso) => new Date(iso).toLocaleString(language, { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

// The bell is on every tab: Back returns to the tab it was tapped from, not always to Home
let origin = "home";

function rememberOrigin() {
  // Moving between Notifications, Messages and Help keeps the first origin
  if (!document.querySelector(".inbox")) {
    origin = document.body.dataset.tab || "home";
  }
}

const backToOrigin = () => button(t.back, () => openTab(origin), "link");

const switcher = (active) => el("div", { className: "tabs-row" },
  ...[["notifications", t.notifications, () => showNotifications()], ["messages", t.messages, () => showMessages()]].map(([name, label, open]) => {
    const item = button(label, open);
    item.setAttribute("aria-pressed", String(name === active));
    return item;
  }));

export function showNotifications() {
  rememberOrigin();
  tab("me");
  let filter = "all";
  let page = 0;
  const filters = el("details", { className: "filters card", open: matchMedia("(min-width: 52rem)").matches });
  const list = el("div", { className: "alerts" });

  function card(item) {
    const [, sign, open] = KINDS[item.kind] ?? ["system", "\u2139\uFE0F", () => openTab("home")];
    const box = el("button", { type: "button", className: item.read ? "alert" : "alert unread" },
      el("span", { className: "alert-sign", textContent: sign, ariaHidden: "true" }),
      el("span", { className: "alert-text" },
        el("strong", { textContent: t[`alert_${item.kind}`] ?? item.kind }),
        el("span", { textContent: describe(item) }),
        el("small", { textContent: when(item.created_at) })),
      el("span", { className: "dot", role: "img", ariaLabel: item.read ? t.read : t.unread }));
    box.onclick = () => {
      markRead([item.id]);
      open();
    };
    return box;
  }

  function draw() {
    const all = notifications();
    const found = all.filter((item) => matches(item, filter));
    page = Math.min(page, Math.max(0, Math.ceil(found.length / PAGE) - 1));
    filters.replaceChildren(el("summary", { textContent: t.filters }), ...FILTERS.map((name) => {
      const item = el("button", { type: "button", className: "filter" },
        el("span", { textContent: t[`filter_${name}`] }),
        el("b", { textContent: String(all.filter((n) => matches(n, name)).length) }));
      item.setAttribute("aria-pressed", String(name === filter));
      item.onclick = () => {
        filter = name;
        page = 0;
        draw();
      };
      return item;
    }));
    const shown = found.slice(page * PAGE, (page + 1) * PAGE);
    const step = (label, sign, delta, disabled) => el("button", { type: "button", className: "pager", ariaLabel: label, textContent: sign, disabled, onclick: () => { page += delta; draw(); } });
    list.replaceChildren(...(shown.length ? shown.map(card) : [el("p", { textContent: t.noNotification })]),
      ...(found.length > PAGE ? [el("div", { className: "pages" },
        step(t.previous, "\u2190", -1, page === 0),
        el("span", { textContent: `${page * PAGE + 1}\u2013${page * PAGE + shown.length} / ${found.length}` }),
        step(t.next, "\u2192", 1, (page + 1) * PAGE >= found.length))] : []),
      ...(all.some((n) => !n.read) ? [button(t.markAllRead, () => { markRead(all.map((n) => n.id)); draw(); }, "link")] : []));
  }

  draw();
  show(el("div", { className: "sub inbox" },
    pageHero("bell", t.notifications, t.notificationsMotto), switcher("notifications"), filters, list,
    backToOrigin()));
  refreshNotifications().then((changed) => changed && draw());
}

export function showMessages() {
  rememberOrigin();
  tab("me");
  const list = el("div", { className: "alerts" });
  function messageCard(item) {
    const remove = button(t.remove, async () => {
      if (remove.textContent !== t.confirmRemove) {
        remove.textContent = t.confirmRemove;
        return;
      }
      if ((await api(`announcements/${item.id}`, {}, "DELETE")).ok) {
        await refresh();
        draw();
      }
    }, "link");
    return el("article", { className: "card message" },
      el("small", { textContent: when(item.created_at) }),
      el("span", { className: "tag wait", textContent: item.audience ? t[`voice_${item.audience}`] : t.wholeChoir }),
      el("p", { textContent: item.body }),
      ...(can("announcements.write") ? [remove] : []));
  }

  function draw() {
    const items = JSON.parse(localStorage.getItem("library"))?.announcements ?? [];
    const recent = items.filter((item) => !isOld(item.created_at));
    const older = items.filter((item) => isOld(item.created_at));
    const nodes = items.length ? recent.map(messageCard) : [el("p", { textContent: t.noAnnouncement })];
    if (older.length) {
      nodes.push(el("details", { className: "archived-list" }, el("summary", { textContent: `${t.archived} (${older.length})` }), ...older.map(messageCard)));
    }
    list.replaceChildren(...nodes);
  }
  draw();
  show(el("div", { className: "sub inbox" },
    pageHero("mail", t.messages, t.messagesMotto), switcher("messages"),
    ...(can("announcements.write") ? [button(t.newAnnouncement, publish)] : []),
    list, backToOrigin()));
  refresh().then(draw);
}

// Suggestions for the developer: everyone writes, the administrator reads.
function feedbackForm() {
  const text = el("textarea", { rows: 4, maxLength: 500, required: true, placeholder: t.feedbackPlaceholder, ariaLabel: t.feedbackTitle });
  const status = el("p", { role: "status" });
  const send = button(t.feedbackSend, async () => {
    if (!text.value.trim()) return;
    send.disabled = true;
    const response = await api("feedback", { body: text.value });
    send.disabled = false;
    // On failure the words stay in the box, to be sent again.
    status.textContent = response.ok ? t.feedbackThanks : errorText(response);
    if (response.ok) text.value = "";
  });
  return el("section", { className: "card feedback" },
    el("h3", { textContent: t.feedbackTitle }), el("p", { textContent: t.feedbackNote }), text, send, status);
}

function feedbackList() {
  const box = el("div", { className: "alerts" });
  if (!can("feedback.read")) return box;
  const draw = async () => {
    const response = await api("feedback");
    if (!response.ok) return box.replaceChildren(el("p", { className: "error", textContent: errorText(response) }));
    box.replaceChildren(el("h3", { textContent: `${t.feedbackReceived} (${response.data.length})` }),
      ...response.data.map((item) => {
        const remove = button(t.remove, async () => {
          if (remove.textContent !== t.confirmRemove) {
            remove.textContent = t.confirmRemove;
            return;
          }
          if ((await api(`feedback/${item.id}`, {}, "DELETE")).ok) draw();
        }, "link");
        return el("article", { className: "card message" },
          el("small", { textContent: `${item.author} \u00B7 ${when(item.created_at)}` }),
          el("p", { textContent: item.body }), remove);
      }));
  };
  draw();
  return box;
}

export function showHelp() {
  rememberOrigin();
  tab("me");
  show(el("div", { className: "sub inbox" },
    pageHero("help", t.help, t.helpMotto),
    ...["offline", "password", "payment", "contact"].map((name) => el("section", { className: "card" },
      el("h3", { textContent: t[`help_${name}_title`] }), el("p", { textContent: t[`help_${name}`] }))),
    feedbackForm(), feedbackList(),
    backToOrigin()));
}
