import { api } from "../core/api.js";
import t, { language } from "../core/i18n.js";
import { pageHero } from "../ui/pageHero.js";
import { avatar, button, el, errorText, show, showAccounts, showPending, tab } from "./auth.js";

const ZONE = "Africa/Lubumbashi";

// Action names are grouped by their first word, so one filter covers a whole area
const ACTION_AREAS = ["account", "member", "cash", "attendance", "alb", "presidency", "history", "announcement", "backup", "report"];
const SIGN_IN_FILTERS = ["", "refused", "ok", "logout"];

function when(at) {
  return new Date(at).toLocaleString(language, {
    timeZone: ZONE, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

function money(amount) {
  return `${amount.toLocaleString(language)} FC`;
}

function megabytes(bytes) {
  return `${(bytes / 1048576).toFixed(1)} Mo`;
}

// Sign-ins refused in 24 h, payments waiting and accounts to approve are the only things that call for action
function attentionItems(data) {
  return [
    { count: data.accounts.pending, label: t.adminAccountsPending, open: () => showPending(showAdministration) },
    { count: data.payments_waiting, label: t.adminPaymentsWaiting, open: null },
    { count: data.refused_sign_ins_24h, label: t.adminRefused24h, open: () => showSignIns(showAdministration, "refused") },
  ].filter((item) => item.count > 0);
}

function attentionPanel(data) {
  const items = attentionItems(data);
  const heading = el("h3", { textContent: t.adminTodo });
  if (items.length === 0) {
    return el("section", { className: "card admin-todo" }, heading, el("p", { className: "muted", textContent: t.adminNothingToDo }));
  }
  const list = el("ul", { className: "admin-todo-list" });
  for (const item of items) {
    const content = [el("strong", { textContent: String(item.count) }), el("span", { textContent: item.label })];
    list.append(el("li", {}, item.open ? el("button", { type: "button", onclick: item.open }, ...content) : el("div", {}, ...content)));
  }
  return el("section", { className: "card admin-todo" }, heading, list);
}

function statCard(label, value, detail = "") {
  return el("li", {}, el("small", { textContent: label }), el("strong", { textContent: String(value) }), el("small", { textContent: detail }));
}

function weekdayOf(day) {
  // Noon avoids a date shifting across midnight when the browser zone differs from the choir's
  return new Date(`${day}T12:00:00`).toLocaleDateString(language, { weekday: "narrow" });
}

function weekChart(days) {
  const peak = Math.max(1, ...days.map((entry) => entry.actions));
  const summary = days.map((entry) => `${entry.day}: ${entry.actions}`).join(", ");
  const bars = el("div", { className: "week-bars", role: "img", ariaLabel: `${t.adminWeek}. ${summary}` });
  for (const entry of days) {
    const bar = el("span", { className: "week-bar" });
    bar.style.setProperty("--h", `${Math.round((entry.actions / peak) * 100)}%`);
    if (entry.refused > 0) bar.classList.add("has-refused");
    bars.append(el("div", {}, el("em", { textContent: String(entry.actions) }), bar, el("small", { textContent: weekdayOf(entry.day) })));
  }
  return el("section", { className: "card" }, el("h3", { textContent: t.adminWeek }), bars);
}

function recentActions(items) {
  const heading = el("h3", { textContent: t.adminRecent });
  if (items.length === 0) return el("section", { className: "card" }, heading, el("p", { className: "muted", textContent: t.noEntries }));
  const list = el("ul", { className: "recent-list" });
  for (const entry of items) {
    const label = t[`action_${entry.action.replace(".", "_")}`] ?? entry.action;
    list.append(
      el(
        "li",
        {},
        el("span", {}, el("strong", { textContent: label }), el("small", { textContent: entry.actor ?? t.systemActor })),
        el("time", { dateTime: entry.at, textContent: when(entry.at) }),
      ),
    );
  }
  return el("section", { className: "card" }, heading, list, button(t.seeAll, () => showJournal(showAdministration), "link"));
}

function shortcuts() {
  const tiles = [
    [t.rolesTitle, () => showAccounts(showAdministration)],
    [t.pendingAccounts, () => showPending(showAdministration)],
    [t.activityJournal, () => showJournal(showAdministration)],
    [t.signInJournal, () => showSignIns(showAdministration)],
    [t.systemInfo, () => showSystem(showAdministration)],
    [t.archiveTitle, () => showArchive(showAdministration)],
    [t.trashTitle, () => showTrash(showAdministration)],
  ];
  return el("section", { className: "admin-tiles" }, ...tiles.map(([label, open]) => button(label, open, "tile")));
}

/** Entry screen of the administrator: what needs attention, the week at a glance, then the journals. */
export async function showAdministration() {
  tab("me");
  const response = await api("admin/dashboard");
  if (!response.ok) return show(el("p", { className: "error", textContent: errorText(response) }));
  const data = response.data;
  const { accounts, members, balance } = data;
  show(
    pageHero("shield", t.administration, t.adminMotto),
    attentionPanel(data),
    el(
      "ul",
      { className: "stat-cards" },
      statCard(t.adminAccountsActive, accounts.active, `${t.adminAccountsSuspended} : ${accounts.suspended}`),
      statCard(t.adminMembersActive, members.active, `${t.adminMembersMinors} : ${members.minors}`),
      statCard(t.balance, money(balance)),
      statCard(t.adminActions24h, data.actions_24h),
    ),
    weekChart(data.week),
    recentActions(data.recent),
    shortcuts(),
  );
  scrollTo(0, 0);
}

function filterSelect(values, label, current, onChange) {
  const select = el(
    "select",
    { ariaLabel: label },
    ...values.map((value) => el("option", { value, textContent: value ? filterLabel(value) : t.filterAll, selected: value === current })),
  );
  select.onchange = () => onChange(select.value);
  return select;
}

function filterLabel(value) {
  return t[`filter_${value}`] ?? value;
}

/** One journal page with a filter and a "load more" button; `rowOf` makes the table cells. */
async function showLog({ title, path, param, filters, headings, rowOf, goBack, startFilter = "" }) {
  tab("me");
  let filter = startFilter;
  const body = el("tbody");
  const more = button(t.loadMore, () => load(false), "row");
  const status = el("p", { className: "error" });
  let next = null;

  async function load(fresh) {
    const query = new URLSearchParams();
    if (filter) query.set(param, filter);
    if (!fresh && next) query.set("before", next);
    const response = await api(`${path}?${query}`);
    if (!response.ok) {
      status.textContent = errorText(response);
      return;
    }
    status.textContent = "";
    if (fresh) body.replaceChildren();
    for (const item of response.data.items) body.append(rowOf(item));
    next = response.data.next;
    more.hidden = next === null;
    if (fresh && response.data.items.length === 0) status.textContent = t.noEntries;
  }

  const select = filterSelect(filters, title, filter, (value) => {
    filter = value;
    load(true);
  });
  show(
    el(
      "section",
      { className: "log" },
      el("h2", { textContent: title }),
      select,
      el(
        "table",
        {},
        el("thead", {}, el("tr", {}, ...headings.map((heading) => el("th", { textContent: heading })))),
        body,
      ),
      status,
      more,
    ),
    button(t.back, goBack, "link"),
  );
  scrollTo(0, 0);
  await load(true);
}

function showJournal(goBack) {
  return showLog({
    title: t.activityJournal,
    path: "admin/activity",
    param: "action",
    filters: ["", ...ACTION_AREAS],
    headings: [t.loginWhen, t.journalWho, t.journalAction],
    goBack,
    rowOf(entry) {
      return el(
        "tr",
        {},
        el("td", {}, el("time", { dateTime: entry.at, textContent: when(entry.at) })),
        el("td", { textContent: entry.actor ?? t.systemActor }),
        el("td", {}, el("span", { textContent: t[`action_${entry.action.replace(".", "_")}`] ?? entry.action }), el("small", { textContent: entry.target })),
      );
    },
  });
}

function showSignIns(goBack, startFilter = "") {
  return showLog({
    startFilter,
    title: t.signInJournal,
    path: "admin/sign-ins",
    param: "result",
    filters: SIGN_IN_FILTERS,
    headings: [t.loginWhen, t.journalWho, t.loginResult],
    goBack,
    rowOf(entry) {
      const refused = !["ok", "logout"].includes(entry.result);
      return el(
        "tr",
        { className: refused ? "failed" : "" },
        el("td", {}, el("time", { dateTime: entry.at, textContent: when(entry.at) })),
        el("td", { textContent: entry.user }),
        el("td", { textContent: t[`login_${entry.result}`] ?? entry.result }),
      );
    },
  });
}

async function showSystem(goBack) {
  tab("me");
  const response = await api("admin/system");
  const link = button(t.back, goBack, "link");
  if (!response.ok) return show(el("p", { className: "error", textContent: errorText(response) }), link);
  const data = response.data;
  const rows = [
    [t.version, __APP_VERSION__],
    [t.sysServerTime, when(data.server_time)],
    [t.sysTimeZone, data.time_zone],
    ...(data.database_bytes === null ? [] : [[t.sysDatabase, megabytes(data.database_bytes)]]),
    [t.adminAccounts, data.counts.accounts],
    [t.members, data.counts.members],
    [t.sysRehearsals, data.counts.rehearsals],
    [t.sysCashEntries, data.counts.cash_entries],
    [t.activityJournal, data.counts.journal_entries],
    [t.signInJournal, data.counts.sign_ins],
    [t.sysOpenSessions, data.counts.open_sessions],
  ];
  show(
    el(
      "section",
      { className: "log" },
      el("h2", { textContent: t.systemInfo }),
      el(
        "table",
        {},
        el("tbody", {}, ...rows.map(([label, value]) => el("tr", {}, el("th", { textContent: label }), el("td", { textContent: String(value) })))),
      ),
    ),
    link,
  );
  scrollTo(0, 0);
}

function dayOf(at) {
  return new Date(at).toLocaleDateString(language, { timeZone: ZONE, day: "numeric", month: "long" });
}

/** Former choristers: kept for the choir's memory, and brought back with one tap. */
async function showArchive(goBack) {
  tab("me");
  const link = button(t.back, goBack, "link");
  const response = await api("members");
  if (!response.ok) return show(el("p", { className: "error", textContent: errorText(response) }), link);
  const former = response.data.filter((member) => member.status === "former");
  const list = el("ul", { className: "people" });

  async function bringBack(member, item) {
    const result = await api(`members/${member.id}`, { status: "active" }, "PATCH");
    if (!result.ok) return;
    item.remove();
    if (!list.children.length) list.replaceWith(el("p", { textContent: t.archiveEmpty }));
  }

  for (const member of former) {
    const item = el("li", {});
    item.append(
      el("div", { className: "member-row" }, avatar(member.full_name), el("strong", { textContent: member.full_name }),
        button(t.restore, () => bringBack(member, item))),
    );
    list.append(item);
  }
  show(
    el("section", { className: "sub" }, el("h2", { textContent: t.archiveTitle }), el("p", { textContent: t.archiveHint }),
      former.length ? list : el("p", { textContent: t.archiveEmpty })),
    link,
  );
  scrollTo(0, 0);
}

/** Deleted announcements and songs wait here for 30 days before they are erased. */
async function showTrash(goBack) {
  tab("me");
  const link = button(t.back, goBack, "link");
  const response = await api("admin/trash");
  if (!response.ok) return show(el("p", { className: "error", textContent: errorText(response) }), link);
  const list = el("ul", { className: "people" });

  async function bringBack(entry, item) {
    const result = await api(`admin/trash/${entry.kind}/${entry.id}/restore`, {});
    if (!result.ok) return;
    item.remove();
    if (!list.children.length) list.replaceWith(el("p", { textContent: t.trashEmpty }));
  }

  for (const entry of response.data) {
    const item = el("li", {});
    item.append(
      el("div", { className: "member-row" },
        el("span", {}, el("strong", { textContent: entry.label }),
          el("small", { textContent: `${t[`kind_${entry.kind}`]} \u00B7 ${t.erasedOn} ${dayOf(entry.purge_on)}` })),
        button(t.restore, () => bringBack(entry, item))),
    );
    list.append(item);
  }
  show(
    el("section", { className: "sub" }, el("h2", { textContent: t.trashTitle }), el("p", { textContent: t.trashHint }),
      response.data.length ? list : el("p", { textContent: t.trashEmpty })),
    link,
  );
  scrollTo(0, 0);
}
