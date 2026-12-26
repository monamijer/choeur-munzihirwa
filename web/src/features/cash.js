import { api, session } from "../core/api.js";
import t, { language } from "../core/i18n.js";
import { downloadButton } from "./reports.js";
import { button, el, errorText, field, form, show, tab } from "./auth.js";

const money = (value) => `${value.toLocaleString(language)} FC`;
const can = (permission) => session.get().user.permissions.includes(permission);
const status = (s) => (s.late_months ? `${t.late} : ${s.late_months} ${t.months} · ${money(s.late_amount)}` : t.upToDate);
const today = () => new Date().toLocaleDateString("sv");
const problem = (response) => show(el("p", { className: "error", textContent: errorText(response) }));

export async function showCash() {
  tab(can("cash.write") ? "cash" : "me");
  const response = await api("cash");
  if (!response.ok) return problem(response);
  const { balance, entries, members, default: amount } = response.data;
  const late = members.filter((m) => m.late_months);
  const rows = entries.map((entry) => el("li", {},
    el("span", {}, el("strong", { textContent: `${entry.direction === "out" ? "−" : "+"} ${money(entry.amount)}` }),
      el("small", { textContent: `${entry.label || t[`category_${entry.category}`]} · ${entry.occurred_on}` })),
    ...(entry.cancellable ? [button(t.cancel, () => cancel(entry))] : [])));
  show(
    el("h2", { textContent: t.cash }),
    el("p", { className: "balance", textContent: money(balance) }),
    ...(can("cash.write") ? [button(t.receive, () => record(members)), button(t.spend, () => record(members, entries))] : []),
    ...(can("cash.approve") ? [button(`${t.defaultDue} : ${money(amount)}`, () => changeDefault(amount), "row")] : []),
    downloadButton("reports/cash.xlsx", "caisse"),
    el("h3", { textContent: `${t.latePayers} (${late.length})` }),
    el("ul", {}, ...late.map((m) => el("li", {}, el("span", {}, el("strong", { textContent: m.full_name }), el("small", { textContent: status(m) }))))),
    el("h3", { textContent: t.history }),
    el("ul", {}, ...rows),
  );
}

// `history` is only given for an expense: past reasons feed the autocomplete.
function record(members, history) {
  const id = crypto.randomUUID();
  const expense = Boolean(history);
  const amount = field("amount", { type: "number", min: 1, step: 1, required: true, inputMode: "numeric" });
  const select = el("select", { name: "member" }, el("option", { value: "", textContent: t.noMember }),
    ...members.map((m) => el("option", { value: m.id, textContent: m.full_name })));
  select.onchange = () => {
    const member = members.find((m) => m.id === select.value);
    if (member) amount.querySelector("input").value = member.late_amount || member.monthly;
  };
  const reasons = [...new Set((history ?? []).filter((e) => e.direction === "out").map((e) => e.label))];
  const reasonField = field("label", { required: true, maxLength: 120 });
  reasonField.querySelector("input").setAttribute("list", "reasons"); // `list` is read-only as a property.
  show(
    form(expense ? t.spend : t.receive, [
      ...(expense
        ? [reasonField,
          el("datalist", { id: "reasons" }, ...reasons.map((value) => el("option", { value })))]
        : [el("label", {}, t.member, select), field("label", { maxLength: 120 })]),
      amount,
      field("occurred_on", { type: "date", value: today(), required: true }),
    ], t.save, async (values) => {
      // Money received without a member is a donation.
      const category = expense ? "expense" : values.member ? "dues" : "donation";
      const response = await api("cash/entries", { ...values, id, category, member: values.member || null });
      if (!response.ok) return response;
      showCash();
    }),
    button(t.back, showCash, "link"),
  );
}

function cancel(entry) {
  show(
    form(`${t.cancel} ${money(entry.amount)}`, [field("reason", { required: true, maxLength: 100 })], t.confirmCancel, async (values) => {
      const response = await api(`cash/entries/${entry.id}/void`, values);
      if (!response.ok) return response;
      showCash();
    }),
    button(t.back, showCash, "link"),
  );
}

function changeDefault(current) {
  show(
    form(t.defaultDue, [field("amount", { type: "number", min: 100, value: current, required: true })], t.save, async (values) => {
      const response = await api("cash/default", values);
      if (!response.ok) return response;
      showCash();
    }),
    el("p", { textContent: t.fromNextMonth }),
    button(t.back, showCash, "link"),
  );
}

export async function showDues() {
  tab("me");
  const response = await api("me/dues");
  if (response.data?.code === "no_member" && can("members.write")) {
    return show(
      el("h2", { textContent: t.myDues }),
      el("p", { textContent: t.createMineHelp }),
      button(t.createMine, async () => { if ((await api("me/member", {})).ok) showDues(); }),
    );
  }
  if (!response.ok) return problem(response);
  const s = response.data;
  show(
    el("h2", { textContent: t.myDues }),
    el("p", { textContent: status(s) }),
    el("p", { textContent: `${s.year} : ${t.paid} ${money(s.year_paid)} · ${t.remaining} ${money(s.year_due - s.year_paid)}` }),
    form(t.myMonthly, [field("amount", { type: "number", min: 100, value: s.monthly, required: true })], t.save, async (values) => {
      const result = await api("me/dues", values);
      if (!result.ok) return result;
      showDues();
    }),
    el("p", { textContent: t.fromNextMonth }),
  );
}

/** One private line on the home screen; silent when the account has no member record. */
export function duesLine() {
  const line = button("", showDues, "row");
  line.hidden = true;
  api("me/dues").then(({ ok, data }) => {
    if (!ok) return;
    line.textContent = `${t.myDues} : ${status(data)}`;
    line.hidden = false;
  });
  return line;
}
