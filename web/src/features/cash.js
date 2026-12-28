import { api, session } from "../core/api.js";
import t, { language } from "../core/i18n.js";
import { downloadButton } from "./reports.js";
import { showCashReport } from "./cashReport.js";
import { button, el, errorText, field, form, show, tab } from "./auth.js";

const money = (value) => `${value.toLocaleString(language)} FC`;
const can = (permission) => session.get().user.permissions.includes(permission);
const status = (s) => (s.late_months ? `${t.late} : ${s.late_months} ${t.months} · ${money(s.late_amount)}` : t.upToDate);
const today = () => new Date().toLocaleDateString("sv");
const problem = (response) => show(el("p", { className: "error", textContent: errorText(response) }));

// The same banner as Songs and Attendance, with the figure that matters most.
const banner = (title, figure) => el("header", { className: "page-banner bronze" },
  el("h2", { textContent: title }), el("p", { textContent: figure }));

export async function showCash() {
  tab("cash");
  const response = await api("cash");
  if (!response.ok) return problem(response);
  const { balance, entries, members, default: amount } = response.data;
  const checks = await api("cash/requests");
  const late = members.filter((m) => m.late_months);
  const rows = entries.map((entry) => el("li", {},
    el("span", {}, el("strong", { textContent: `${entry.direction === "out" ? "−" : "+"} ${money(entry.amount)}` }),
      el("small", { textContent: `${entry.label || t[`category_${entry.category}`]} · ${entry.occurred_on}` })),
    ...(entry.cancellable ? [button(t.cancel, () => cancel(entry))] : [])));
  const side = el("div", { className: "page-side" },
    ...(can("cash.write")
      ? [el("div", { className: "actions" },
        button(t.receive, () => record(members)),
        button(t.spend, () => record(members, entries), "secondary"))]
      : []),
    ...(can("cash.approve") ? [button(`${t.defaultDue} : ${money(amount)}`, () => changeDefault(amount), "row")] : []),
    button(t.reports, () => showCashReport(), "row"));
  const main = el("div", { className: "page-main" },
    ...(checks.ok && checks.data.waiting ? [el("h3", { textContent: `${t.toCheck} (${checks.data.waiting})` }),
      el("ul", {}, ...checks.data.to_check.filter((r) => r.status === "pending").map(checkRow))] : []),
    ...(late.length
      ? [el("h3", { textContent: `${t.latePayers} (${late.length})` }),
        el("ul", {}, ...late.map((m) => el("li", {},
          el("span", {}, el("strong", { textContent: m.full_name }), el("small", { textContent: status(m) })))))]
      : []),
    el("h3", { textContent: t.history }),
    el("ul", {}, ...rows));
  show(el("div", { className: "split-page" }, banner(t.cash, money(balance)), side, main));
}

function checkRow(request) {
  function done(result, label) {
    row.querySelectorAll("button").forEach((button) => button.remove());
    note.textContent = result.ok ? label : errorText(result);
  }

  const note = el("small", { textContent: `${request.paid_on}${request.note ? ` · ${request.note}` : ""}` });
  const confirm = button(t.approve, async () => done(await api(`cash/requests/${request.id}/approve`, {}), t.approved));
  const refuse = button(t.reject, () => reject(request), "link");
  const row = el("li", {}, el("span", {}, el("strong", { textContent: `${request.member} · ${money(request.amount)}` }), note), confirm, refuse);
  return row;
}

function reject(request) {
  show(
    form(`${t.reject} ${money(request.amount)}`, [field("reason", { required: true, maxLength: 100 })], t.reject, async (values) => {
      const response = await api(`cash/requests/${request.id}/reject`, values);
      if (!response.ok) return response;
      showCash();
    }),
    button(t.back, showCash, "link"),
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
  tab("cash");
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
  const requests = await api("cash/requests");
  const mine = requests.ok ? requests.data.mine : [];
  const side = el("div", { className: "page-side" },
    button(t.declarePayment, showDeclare),
    downloadButton("me/dues/sheet.pdf", "ma-fiche", t.pdfMySheet));
  const main = el("div", { className: "page-main" },
    el("p", { textContent: `${s.year} : ${t.paid} ${money(s.year_paid)} · ${t.remaining} ${money(s.year_due - s.year_paid)}` }),
    form(t.myMonthly, [field("amount", { type: "number", min: 100, value: s.monthly, required: true })], t.save, async (values) => {
      const result = await api("me/dues", values);
      if (!result.ok) return result;
      showDues();
    }),
    el("p", { textContent: t.fromNextMonth }),
    ...(mine.length ? [el("h3", { textContent: t.myRequests }), el("ul", {}, ...mine.map(requestRow))] : []));
  show(el("div", { className: "split-page" }, banner(t.myDues, status(s)), side, main));
}

function requestRow(request) {
  const detail = request.status === "rejected" && request.reject_reason ? ` · ${request.reject_reason}` : "";
  const cancelNow = button(t.cancel, async () => { if ((await api(`cash/requests/${request.id}/cancel`, {})).ok) showDues(); }, "link");
  return el("li", {}, el("span", {}, el("strong", { textContent: money(request.amount) }),
    el("small", { textContent: `${t[`status_${request.status}`]} · ${request.treasurer} · ${request.paid_on}${detail}` })),
  ...(request.status === "pending" ? [cancelNow] : []));
}

async function showDeclare() {
  const response = await api("cash/treasurers");
  if (!response.ok) return problem(response);
  if (!response.data.length) return show(el("p", { textContent: t.noTreasurer }), button(t.back, showDues, "link"));
  // One id per opening of the form: a retry cannot count twice
  const id = crypto.randomUUID();
  const choice = el("label", {}, t.treasurerChoice, el("select", { name: "treasurer", required: true },
    ...response.data.map((p) => el("option", { value: p.id, textContent: p.full_name }))));
  show(
    form(t.declarePayment, [
      field("amount", { type: "number", min: 100, max: 1000000, step: 1, required: true, inputMode: "numeric" }),
      field("paid_on", { type: "date", value: today(), max: today(), required: true }),
      choice,
      field("payNote", { maxLength: 60 }),
    ], t.send, async ({ amount, paid_on, treasurer, payNote }) => {
      const result = await api("cash/requests", { id, treasurer, amount: Number(amount), paid_on, note: payNote });
      if (!result.ok) return result;
      showDues();
    }),
    button(t.back, showDues, "link"),
  );
}

/** One private line on the home screen; silent when the account has no member record. */
export function duesLine() {
  const line = button("", showDues, "row");
  line.hidden = true;
  const waiting = button("", showCash, "row");
  waiting.hidden = true;
  api("me/dues", undefined, "GET", { quiet: true }).then(({ ok, data }) => {
    if (!ok) return;
    line.textContent = `${t.myDues} : ${status(data)}`;
    line.hidden = false;
  });
  async function showWaiting() {
    const { ok, data } = await api("cash/requests", undefined, "GET", { quiet: true });
    if (!ok || !data.waiting) return;
    waiting.textContent = `${data.waiting} ${t.waitingPayments}`;
    waiting.hidden = false;
  }

  // A treasurer is told as soon as the app opens that payments are waiting
  if (can("cash.write")) showWaiting();
  return el("div", { className: "summary" }, waiting, line);
}
