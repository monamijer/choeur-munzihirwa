import { showMasses } from "./masses.js";
import { api, session } from "../core/api.js";
import t, { language } from "../core/i18n.js";
import { showPresenceList } from "./reports.js";
import { button, el, field, form, show, tab } from "./auth.js";
import { pageHero } from "../ui/pageHero.js";

const KEY = "attendance";
const STATUSES = ["present", "late", "absent", "excused"];
let timer;

// Data is kept per account, and only for this visit on a borrowed phone.
function storage() {
  return sessionStorage.getItem("session") ? sessionStorage : localStorage;
}

function load() {
  const data = JSON.parse(storage().getItem(KEY));
  if (data?.owner === session.get()?.user.id) {
    return data;
  }
  const owner = session.get()?.user.id;
  return { owner, rehearsals: [], members: [], marks: [], newRehearsals: {}, pending: {}, problems: 0 };
}

function save(data) {
  storage().setItem(KEY, JSON.stringify(data));
}

export function unsent() {
  const data = load();
  return Object.keys(data.pending).length + Object.keys(data.newRehearsals).length;
}

export function forget() {
  storage().removeItem(KEY);
}

export async function sync() {
  if (!session.get()?.user.permissions?.includes("attendance.read")) {
    return;
  }
  const sent = load();
  if (unsent()) {
    const body = { rehearsals: Object.values(sent.newRehearsals), marks: Object.values(sent.pending) };
    const response = await api("attendance/sync", body, "POST", { quiet: true });
    if (!response.ok) {
      return;
    }
    const data = load(); // Taps made while sending must survive.
    for (const id in sent.newRehearsals) {
      delete data.newRehearsals[id];
    }
    for (const [key, mark] of Object.entries(sent.pending)) {
      if (data.pending[key]?.captured_at === mark.captured_at) {
        delete data.pending[key];
      } else if (data.pending[key]) {
        data.pending[key].base = mark.status;
      }
    }
    data.problems = response.data.conflicts.length + response.data.locked.length;
    save(data);
  }
  const response = await api("attendance", undefined, "GET", { quiet: true });
  if (response.ok) {
    save({ ...load(), ...response.data });
  }
  document.dispatchEvent(new Event("synced"));
}

function canWrite() {
  return session.get().user.permissions.includes("attendance.write");
}

function format(rehearsal, options) {
  return new Date(rehearsal.starts_at).toLocaleString(language, options);
}

function rehearsalRow(rehearsal) {
  const row = button("", () => showSheet(rehearsal), "row session");
  const time = format(rehearsal, { hour: "2-digit", minute: "2-digit" });
  row.append(
    el(
      "span",
      { className: "day" },
      el("b", { textContent: format(rehearsal, { day: "numeric" }) }),
      el("small", { textContent: format(rehearsal, { month: "short" }) }),
    ),
    el(
      "span",
      { className: "what" },
      el("strong", { textContent: format(rehearsal, { weekday: "long" }) }),
      el("small", {
        textContent: [time, rehearsal.place, new Date(rehearsal.ends_at) < new Date() && t.rehearsalOver]
          .filter(Boolean)
          .join(", "),
      }),
    ),
  );
  return row;
}

export function showAttendance() {
  const data = load();
  const added = Object.values(data.newRehearsals);
  const known = data.rehearsals.filter((rehearsal) => !data.newRehearsals[rehearsal.id]);
  const rehearsals = [...added, ...known].sort((a, b) => b.starts_at.localeCompare(a.starts_at));
  tab("attendance");
  // The next rehearsal leads; when none is planned, the latest one does.
  const now = new Date();
  const coming = rehearsals.filter((r) => new Date(r.starts_at) >= now).sort((x, y) => x.starts_at.localeCompare(y.starts_at));
  const featured = coming[0] ?? rehearsals[0];
  const others = rehearsals.filter((r) => r !== featured);
  show(el("div", { className: "screen" },
    pageHero("calendar", t.tab_attendance, t.attendanceMotto),
    featured ? featuredCard(featured, coming.length > 0) : el("p", { textContent: t.noRehearsal }),
    el("div", { className: "screen-actions" },
      ...(canWrite() ? [button(t.newRehearsal, showNewRehearsal)] : []),
      button(t.presenceList, showPresenceList, "row"),
      button(t.sungMasses, () => showMasses(showAttendance), "row")),
    ...(others.length
      ? [el("section", { className: "card" }, el("h3", { textContent: t.otherRehearsals }),
        el("div", { className: "group" }, ...others.map(rehearsalRow)))]
      : [])));
}

function featuredCard(rehearsal, upcoming) {
  const data = load();
  const marks = data.members.map((member) => data.pending[`${rehearsal.id}|${member.id}`]?.status
    ?? data.marks.find((mark) => mark.rehearsal === rehearsal.id && mark.member === member.id)?.status);
  const count = (status) => el("div", { className: `count ${status}` },
    el("strong", { textContent: String(marks.filter((mark) => mark === status).length) }),
    el("small", { textContent: t[`mark_${status}`] }));
  return el("section", { className: "card featured" },
    el("h3", { textContent: upcoming ? t.nextRehearsalTitle : t.lastRehearsalTitle }),
    el("div", { className: "when" },
      el("span", { className: "when-tile" },
        el("small", { textContent: format(rehearsal, { weekday: "short" }) }),
        el("b", { textContent: format(rehearsal, { day: "numeric" }) }),
        el("small", { textContent: format(rehearsal, { month: "short" }) })),
      el("span", {},
        el("strong", { textContent: format(rehearsal, { hour: "2-digit", minute: "2-digit" }) }),
        el("small", { textContent: rehearsal.place || "" }))),
    el("div", { className: "counts" }, count("present"), count("absent"), count("late")),
    button(t.seeDetail, () => showSheet(rehearsal)));
}

function showNewRehearsal() {
  // Rehearsals usually start at the time the administrator set.
  const local = `${new Date().toLocaleDateString("sv")}T${load().default_time ?? "15:00"}`;
  const fields = [
    field("starts_at", { type: "datetime-local", value: local, required: true }),
    field("hours", { type: "number", value: 2, min: 1, max: 8, required: true }),
    field("place", { maxLength: 80 }),
  ];
  show(
    form(t.newRehearsal, fields, t.save, async ({ starts_at: startsAt, hours, place }) => {
      const start = new Date(startsAt);
      const end = new Date(start.getTime() + hours * 3600000);
      const id = crypto.randomUUID();
      const rehearsal = { id, starts_at: start.toISOString(), ends_at: end.toISOString(), place };
      const data = load();
      data.newRehearsals[id] = rehearsal;
      save(data);
      showSheet(rehearsal);
      sync();
    }),
    button(t.back, showAttendance, "link"),
  );
}

function showSheet(rehearsal) {
  const keyOf = (member) => `${rehearsal.id}|${member.id}`;
  const summary = el("dl", { className: "summary-counts" });
  const state = el("p", { role: "status" });
  const body = el("tbody");

  function statusOf(data, member) {
    const saved = data.marks.find((mark) => mark.rehearsal === rehearsal.id && mark.member === member.id);
    return data.pending[keyOf(member)]?.status ?? saved?.status;
  }

  // Updates figures and radios in place, so keyboard focus is never lost.
  function refresh() {
    const data = load();
    summary.replaceChildren(
      ...STATUSES.map((status) => {
        const total = data.members.filter((member) => statusOf(data, member) === status).length;
        return el("div", {}, el("dd", { textContent: total }), el("dt", { textContent: t[`mark_${status}`] }));
      }),
    );
    const problems = data.problems ? `, ${data.problems} ${t.refused}` : "";
    state.textContent = `${unsent() ? t.savedHere : t.sent}${problems}`;
    for (const radio of body.querySelectorAll("input")) {
      radio.checked = statusOf(data, { id: radio.dataset.member }) === radio.value;
    }
  }

  function mark(members, status) {
    const data = load();
    for (const member of members) {
      const previous = data.pending[keyOf(member)];
      const base = previous ? previous.base : (statusOf(data, member) ?? null);
      const capturedAt = new Date().toISOString();
      const entry = { rehearsal: rehearsal.id, member: member.id, status, base, captured_at: capturedAt };
      data.pending[keyOf(member)] = entry;
    }
    save(data);
    refresh();
    clearTimeout(timer);
    timer = setTimeout(sync, 1500);
  }

  // One cell per state: the whole cell is the touch target
  function choice(member, status) {
    const radio = el("input", {
      type: "radio",
      name: `mark-${member.id}`,
      value: status,
      disabled: !canWrite(),
      ariaLabel: `${member.full_name}, ${t[`mark_${status}`]}`,
    });
    radio.dataset.member = member.id;
    radio.onchange = () => mark([member], status);
    return el("td", {}, el("label", { className: `mark ${status}` }, radio, el("i", { ariaHidden: "true" })));
  }

  function render() {
    const query = search.value.toLowerCase();
    const members = load().members.filter((member) => member.full_name.toLowerCase().includes(query));
    body.replaceChildren(
      ...members.map((member) =>
        el(
          "tr",
          {},
          el("th", { scope: "row", textContent: member.full_name }),
          ...STATUSES.map((status) => choice(member, status)),
        ),
      ),
    );
    refresh();
  }

  const search = el("input", { type: "search", placeholder: t.search, ariaLabel: t.search, oninput: render });
  const columns = STATUSES.map((status) =>
    el("abbr", { title: t[`mark_${status}`], textContent: t[`markShort_${status}`], className: `col ${status}` }),
  );
  const table = el(
    "table",
    { className: "sheet-table" },
    el(
      "thead",
      { className: "sr" },
      el("tr", {}, el("th", { textContent: t.full_name }), ...STATUSES.map((status) => el("th", { textContent: t[`mark_${status}`] }))),
    ),
    body,
  );
  // The date and the column letters stay under the app bar while the names scroll
  const head = el(
    "div",
    { className: "sheet-head" },
    el("h2", { textContent: format(rehearsal, { weekday: "long", day: "numeric", month: "long" }) }),
    summary,
    el("div", { className: "sheet-columns", ariaHidden: "true" }, el("span"), ...columns),
  );
  const allPresent = canWrite()
    ? [
        button(
          t.allPresent,
          () => {
            const data = load();
            mark(data.members.filter((member) => !statusOf(data, member)), "present");
          },
          "row",
        ),
      ]
    : [];

  show(
    el("div", { className: "sheet" }, head, state, ...allPresent, search, table, button(t.send, sync, "link"), button(t.back, showAttendance, "link")),
  );
  document.addEventListener("synced", function onSync() {
    if (body.isConnected) {
      refresh();
    } else {
      document.removeEventListener("synced", onSync);
    }
  });
  render();
  scrollTo(0, 0);
}
