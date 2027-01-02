import { api } from "../core/api.js";
import t from "../core/i18n.js";
import { pageHero, crown } from "../ui/pageHero.js";
import { avatar, button, el, errorText, field, form, show, tab } from "./auth.js";
import { downloadButton } from "./reports.js";

const problem = (response) => show(el("p", { className: "error", textContent: errorText(response) }));
const canWrite = (user) => user.permissions.includes("members.write");

export async function showMembers(user) {
  // Members is a sub-page of "me", reached from the menu
  tab("me");
  const response = await api("members");
  if (!response.ok) return problem(response);
  const list = el("ul", { className: "people" });
  const row = (m) => {
    const state = m.needs_consent ? t.needsConsent : t[`status_${m.status}`];
    const body = [avatar(m.full_name), el("strong", { textContent: m.full_name }),
      el("span", { className: `tag ${m.status === "active" && !m.needs_consent ? "ok" : "wait"}`, textContent: state })];
    // The whole line opens the member for those who may change it; others may still take the sheet.
    if (canWrite(user)) return el("li", {}, el("button", { type: "button", className: "member-row chevron", onclick: () => showMember(user, m) }, ...body));
    return el("li", {}, el("div", { className: "member-row" }, ...body,
      ...(user.permissions.includes("cash.read") ? [downloadButton(`reports/members/${m.id}/sheet.pdf`, "fiche", t.sheetShort)] : [])));
  };
  const render = (query) => list.replaceChildren(...response.data
    .filter((m) => m.full_name.toLowerCase().includes(query.toLowerCase())).map(row));
  const search = el("input", { type: "search", placeholder: t.search, ariaLabel: t.search, oninput: () => render(search.value) });
  show(el("div", { className: "sub" },
    pageHero("people", t.members, t.memberCount.replace("{n}", response.data.length)),
    ...(canWrite(user) ? [button(t.addMember, () => showMember(user)), button(t.importExcel, () => showImport(user))] : []),
    search, list));
  render("");
}

function showMember(user, member) {
  const input = (name, type = "text") => field(name, { type, value: member?.[name] ?? "", required: name === "full_name" });
  const status = el("select", { name: "status" }, ...["trainee", "active", "suspended", "former"].map((value) =>
    el("option", { value, textContent: t[`status_${value}`], selected: value === (member?.status ?? "active") })));
  const exempt = el("input", { type: "checkbox", name: "is_exempt", checked: member?.is_exempt ?? false });
  const dates = ["birth_date", "alb_date", "joined_on", "consent_on"];
  show(
    form(member ? member.full_name : t.addMember, [
      input("full_name"), input("birth_date", "date"), input("alb_date", "date"), input("phone", "tel"), input("email", "email"),
      input("joined_on", "date"), input("guardian_name"), input("guardian_phone", "tel"), input("consent_on", "date"),
      input("account"), el("label", {}, t.status, status), el("label", { className: "check" }, exempt, t.is_exempt),
    ], t.save, async (values) => {
      const body = { ...values, is_exempt: exempt.checked, account: values.account.trim() || null };
      for (const name of dates) body[name] ||= null;
      const response = await api(member ? `members/${member.id}` : "members", body, member ? "PATCH" : "POST");
      if (!response.ok) return response;
      showMembers(user);
    }),
    ...(member && user.permissions.includes("cash.read")
      ? [downloadButton(`reports/members/${member.id}/sheet.pdf`, "fiche", t.pdfSheet)] : []),
    button(t.back, () => showMembers(user), "link"),
  );
  crown("people", t.memberMotto);
}

function showImport(user) {
  const picker = el("input", { type: "file", accept: ".xlsx" });
  const report = el("div", { role: "status" });
  const send = async (commit) => {
    const body = new FormData();
    body.append("file", picker.files[0]);
    body.append("commit", commit ? "1" : "0");
    report.textContent = t.reading;
    const response = await api("members/import", body);
    if (!response.ok) return report.replaceChildren(el("p", { className: "error", textContent: errorText(response) }));
    const { new: added, duplicates, errors, needs_consent: consent, saved } = response.data;
    report.replaceChildren(
      el("p", { textContent: `${saved ? t.imported : t.toImport} : ${added} · ${t.duplicates} : ${duplicates} · ${t.needsConsent} : ${consent}` }),
      ...errors.map((e) => el("p", { className: "error", textContent: `${t.line} ${e.line} : ${e.field}` })),
      ...(!saved && added && !errors.length ? [button(t.confirmImport, () => send(true))] : []),
    );
  };
  picker.onchange = () => picker.files.length && send(false);
  show(el("h2", { textContent: t.importExcel }), picker, report, button(t.back, () => showMembers(user), "link"));
  crown("people", t.memberMotto);
}
