import { api, session } from "../core/api.js";
import t, { language } from "../core/i18n.js";
import { showPresenceList } from "./reports.js";
import { avatar, button, el, field, form, show, tab } from "./auth.js";

const KEY = "attendance";
const NEXT = { undefined: "present", present: "absent", absent: "late", late: "excused", excused: "present" };
let timer;

// Data is kept per account, and only for this visit on a borrowed phone.
const storage = () => (sessionStorage.getItem("session") ? sessionStorage : localStorage);
const empty = () => ({ owner: session.get()?.user.id, rehearsals: [], members: [], marks: [], newRehearsals: {}, pending: {}, problems: 0 });
function load() {
  const data = JSON.parse(storage().getItem(KEY));
  return data?.owner === session.get()?.user.id ? data : empty();
}
const save = (data) => storage().setItem(KEY, JSON.stringify(data));
export const unsent = () => Object.keys(load().pending).length + Object.keys(load().newRehearsals).length;
export const forget = () => storage().removeItem(KEY);

export async function sync() {
  if (!session.get()?.user.permissions?.includes("attendance.read")) return;
  const sent = load();
  if (unsent()) {
    const response = await api("attendance/sync", { rehearsals: Object.values(sent.newRehearsals), marks: Object.values(sent.pending) });
    if (!response.ok) return;
    const data = load(); // Taps made while sending must survive.
    for (const id in sent.newRehearsals) delete data.newRehearsals[id];
    for (const [key, mark] of Object.entries(sent.pending)) {
      if (data.pending[key]?.captured_at === mark.captured_at) delete data.pending[key];
      else if (data.pending[key]) data.pending[key].base = mark.status;
    }
    data.problems = response.data.conflicts.length + response.data.locked.length;
    save(data);
  }
  const response = await api("attendance");
  if (response.ok) save({ ...load(), ...response.data });
  document.dispatchEvent(new Event("synced"));
}

const rehearsalsOf = (data) => [...Object.values(data.newRehearsals),
  ...data.rehearsals.filter((r) => !data.newRehearsals[r.id])].sort((a, b) => b.starts_at.localeCompare(a.starts_at));
const label = (r) => new Date(r.starts_at).toLocaleString(language, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const canWrite = () => session.get().user.permissions.includes("attendance.write");

export function showAttendance() {
  const items = rehearsalsOf(load()).map((r) => button(`${label(r)} ${r.place}`, () => showSheet(r), "row"));
  tab("attendance");
  show(
    el("h2", { textContent: t.attendance }),
    ...(canWrite() ? [button(t.newRehearsal, showNewRehearsal)] : []),
    button(t.presenceList, showPresenceList, "row"),
    ...(items.length ? items : [el("p", { textContent: t.noRehearsal })]),
  );
}

function showNewRehearsal() {
  const local = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  show(
    form(t.newRehearsal, [
      field("starts_at", { type: "datetime-local", value: local, required: true }),
      field("hours", { type: "number", value: 2, min: 1, max: 8, required: true }),
      field("place", { maxLength: 80 }),
    ], t.save, async ({ starts_at, hours, place }) => {
      const start = new Date(starts_at);
      const rehearsal = { id: crypto.randomUUID(), starts_at: start.toISOString(), ends_at: new Date(+start + hours * 3600000).toISOString(), place };
      const data = load();
      data.newRehearsals[rehearsal.id] = rehearsal;
      save(data);
      showSheet(rehearsal);
      sync();
    }),
    button(t.back, showAttendance, "link"),
  );
}

function showSheet(rehearsal) {
  const count = el("p", { role: "status" });
  const list = el("ul");
  const search = el("input", { type: "search", placeholder: t.search, ariaLabel: t.search, oninput: () => render() });
  const keyOf = (member) => `${rehearsal.id}|${member.id}`;
  const statusOf = (data, member) => data.pending[keyOf(member)]?.status
    ?? data.marks.find((m) => m.rehearsal === rehearsal.id && m.member === member.id)?.status;

  function mark(members, next) {
    const data = load();
    for (const member of members) {
      const previous = data.pending[keyOf(member)];
      const base = previous ? previous.base : (statusOf(data, member) ?? null);
      data.pending[keyOf(member)] = { rehearsal: rehearsal.id, member: member.id, status: next(statusOf(data, member)), base, captured_at: new Date().toISOString() };
    }
    save(data);
    render();
    clearTimeout(timer);
    timer = setTimeout(sync, 1500);
  }

  function render() {
    const data = load();
    const present = data.members.filter((m) => ["present", "late"].includes(statusOf(data, m))).length;
    const state = unsent() ? t.savedHere : t.sent;
    count.textContent = `${present}/${data.members.length} · ${state}${data.problems ? ` · ${data.problems} ${t.refused}` : ""}`;
    list.replaceChildren(...data.members.filter((m) => m.full_name.toLowerCase().includes(search.value.toLowerCase())).map((member) => {
      const status = statusOf(data, member);
      const toggle = button(t[`mark_${status ?? "none"}`], () => mark([member], (current) => NEXT[current]), `mark ${status ?? ""}`);
      toggle.disabled = !canWrite();
      return el("li", {}, avatar(member.full_name), el("span", {}, el("strong", { textContent: member.full_name })), toggle);
    }));
  }

  const allPresent = () => mark(load().members.filter((m) => !statusOf(load(), m)), () => "present");
  show(
    el("h2", { textContent: label(rehearsal) }), count, search,
    ...(canWrite() ? [button(t.allPresent, allPresent)] : []),
    list, button(t.send, sync), button(t.back, showAttendance, "link"),
  );
  document.addEventListener("synced", function refresh() {
    if (list.isConnected) render();
    else document.removeEventListener("synced", refresh);
  });
  render();
}
