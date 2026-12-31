import { api, session } from "../core/api.js";
import t, { language } from "../core/i18n.js";
import { downloadButton } from "./reports.js";
import { pageHero } from "../ui/pageHero.js";
import { showCashReport } from "./cashReport.js";
import { button, el, errorText, field, form, show, tab } from "./auth.js";

const money = (value) => `${value.toLocaleString(language)} FC`;
const can = (...names) => names.some((name) => session.get().user.permissions.includes(name));
const status = (s) => (s.late_months ? `${t.late} : ${s.late_months} ${t.months} · ${money(s.late_amount)}` : t.upToDate);
const today = () => new Date().toLocaleDateString("sv");
const problem = (response) => show(el("p", { className: "error", textContent: errorText(response) }));

const shortDay = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString(language);

const banner = () => pageHero("coins", t.cash, t.cashMotto);

// "+12 %" against the month before; nothing when there is no earlier figure to compare with.
function trend(now, before) {
  if (!(before > 0)) return null;
  const change = Math.round(((now - before) / before) * 100);
  return el("em", { className: change < 0 ? "down" : "up", textContent: `${change < 0 ? "" : "+"}${change} %` });
}

function previousMonth() {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth() - 1, 1).toLocaleDateString("sv");
  const to = new Date(now.getFullYear(), now.getMonth(), 0).toLocaleDateString("sv");
  return `reports/cash?from=${from}&to=${to}`;
}

const figure = (kind, mark, label, value) => el("div", { className: `cash-figure ${kind}` },
  el("span", { className: "cash-mark", textContent: mark, ariaHidden: "true" }),
  el("span", {}, el("small", { textContent: label }), el("strong", { textContent: value })));

const panel = (title, ...content) => el("section", { className: "cash-panel" }, el("h3", { textContent: title }), ...content);

function table(headings, rows, className = "") {
  return el("table", { className: `cash-table ${className}` },
    el("thead", {}, el("tr", {}, ...headings.map((textContent) => el("th", { scope: "col", textContent })))),
    el("tbody", {}, ...rows));
}

const RECENT = 5;

function entryRow(entry, index) {
  const signed = entry.direction === "out" ? -entry.amount : entry.amount;
  // A cancellation is a negative counter-entry; the line it cancels can no longer be cancelled.
  const state = entry.amount < 0 ? "reversal" : entry.cancellable ? "valid" : "voided";
  const category = t[`category_${entry.category}`];
  const amount = `${signed < 0 ? "\u2212" : "+"}${money(Math.abs(signed))}`;
  const open = () => showEntry(entry, amount, state);
  // The label is a button for the keyboard; the whole line opens the entry on touch.
  return el("tr", { hidden: index >= RECENT, className: state, onclick: open },
    el("td", { className: "date", textContent: shortDay(entry.occurred_on) }),
    el("td", { className: "what" }, button(entry.label || category, open, "link")),
    el("td", { className: "kind", textContent: category }),
    el("td", { className: `amount ${signed < 0 ? "out" : "in"}`, textContent: amount }),
    el("td", { className: "state" }, el("span", { className: `badge-${state}`, textContent: t[`entry_${state}`] })));
}

function showEntry(entry, amount, state) {
  tab("cash");
  show(
    el("h2", { textContent: entry.label || t[`category_${entry.category}`] }),
    el("p", { className: "entry-amount", textContent: amount }),
    el("p", { textContent: `${shortDay(entry.occurred_on)} \u00B7 ${t[`category_${entry.category}`]} \u00B7 ${t[`entry_${state}`]}` }),
    ...(entry.cancellable && can("cash.write", "cash.approve") ? [button(t.cancel, () => cancel(entry), "secondary")] : []),
    button(t.back, showCash, "link"),
  );
}

export async function showCash() {
  tab("cash");
  const response = await api("cash");
  if (!response.ok) return problem(response);
  const { balance, entries, members, default: amount } = response.data;
  const limits = { balance, due: amount };
  // The list above is cut at 50 lines: the totals of the month come from the report.
  const [checks, month, last] = await Promise.all([
    api("cash/requests"),
    api(`reports/cash?from=${today().slice(0, 8)}01&to=${today()}`),
    api(previousMonth()),
  ]);
  const late = members.filter((m) => m.late_months);
  const total = (name) => (month.ok ? money(month.data[name]) : "\u2014");

  const rows = entries.map(entryRow);
  const more = button(t.showMore, () => {
    for (const row of rows) row.hidden = false;
    more.remove();
  }, "link");
  const waiting = checks.ok && checks.data.waiting
    ? [panel(`${t.toCheck} (${checks.data.waiting})`,
      el("ul", {}, ...checks.data.to_check.filter((r) => r.status === "pending").map(checkRow)))]
    : [];

  const monthly = (kind, mark, label, name) => {
    const card = figure(kind, mark, label, total(name));
    const change = month.ok && last.ok ? trend(month.data[name], last.data[name]) : null;
    if (change) card.lastChild.append(change);
    return card;
  };
  const balanceCard = figure("balance", "\u2197", t.balance, money(balance));
  const change = month.ok ? trend(balance, month.data.opening) : null;
  if (change) balanceCard.lastChild.append(el("span", { className: "since" }, change, ` ${t.sinceLastMonth}`));
  const due = el("button", { type: "button", className: "cash-due", disabled: !can("cash.approve"), onclick: () => changeDefault(amount) },
    el("span", { className: "cash-mark", textContent: "\u{1F465}\uFE0E", ariaHidden: "true" }),
    el("span", {}, el("strong", { textContent: t.defaultDue }), el("small", { textContent: money(amount) })));

  show(el("div", { className: "cash-page" },
    banner(),
    el("div", { className: "cash-figures" }, balanceCard,
      monthly("in", "\u2191", t.monthIncome, "income"),
      monthly("out", "\u2193", t.monthSpent, "spent")),
    ...(can("cash.write")
      ? [el("div", { className: "cash-actions" },
        button(`\u2913  ${t.receive}`, () => record(members, undefined, limits)),
        button(`\u2912  ${t.spend}`, () => record(members, entries, limits), "spend"))]
      : []),
    due,
    el("div", { className: "cash-main" },
      ...waiting,
      panel(t.history,
        entries.length
          ? table([t.colDate, t.colLabel, t.colCategory, t.colAmount, t.colState], rows, "entries")
          : el("p", { textContent: t.noEntry }),
        ...(entries.length > RECENT ? [more] : []),
        button(t.seeAll, () => showCashReport("all"), "link")),
      ...(late.length
        ? [panel(`${t.latePayers} (${late.length})`, table([t.member, t.colMonths, t.colAmount], late.map((m) =>
          el("tr", {},
            el("td", { className: "what" }, el("span", { textContent: m.full_name })),
            el("td", { textContent: String(m.late_months) }),
            el("td", { className: "amount out", textContent: money(m.late_amount) })))))]
        : [])),
    el("aside", { className: "cash-reports" },
      el("h3", { textContent: t.reports }),
      ...["month", "year", "all"].map((period) => button(t[`period_${period}`], () => showCashReport(period), "row")))));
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
// `limits` holds the least that can be received and the most that can be spent.
function record(members, history, limits) {
  const id = crypto.randomUUID();
  const expense = Boolean(history);
  const bounds = expense ? { min: 1, max: limits.balance } : { min: limits.due, value: limits.due };
  const amount = field("amount", { type: "number", step: 1, required: true, inputMode: "numeric", ...bounds });
  const select = el("select", { name: "member" }, el("option", { value: "", textContent: t.noMember }),
    ...members.map((m) => el("option", { value: m.id, textContent: m.full_name })));
  select.onchange = () => {
    const member = members.find((m) => m.id === select.value);
    const input = amount.querySelector("input");
    input.min = member ? member.monthly || limits.due : limits.due;
    input.value = member ? Math.max(member.late_amount, Number(input.min)) : limits.due;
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
  const remaining = Math.max(0, s.year_due - s.year_paid);
  const late = Boolean(s.late_months);
  show(el("div", { className: "cash-page member" },
    banner(),
    el("button", { type: "button", className: "cash-due big", onclick: () => changeMonthly(s.monthly) },
      el("span", { className: "cash-mark", textContent: "\u{1F465}\uFE0E", ariaHidden: "true" }),
      el("span", {}, el("strong", { textContent: t.myDues }), el("b", { textContent: money(s.monthly) }),
        el("small", { textContent: `${t.monthlyAmount} \u00B7 ${t.changeAmount}` }))),
    el("div", { className: `cash-status ${late ? "late" : "ok"}` },
      el("span", { className: "cash-mark", textContent: late ? "!" : "\u2713", ariaHidden: "true" }),
      el("span", {}, el("small", { textContent: t.colState }), el("strong", { textContent: status(s) }),
        el("small", { textContent: `${s.year} : ${t.paid} ${money(s.year_paid)} \u00B7 ${t.remaining} ${money(remaining)}` }))),
    el("div", { className: "cash-actions" },
      button(t.declarePayment, showDeclare),
      downloadButton("me/dues/sheet.pdf", "ma-fiche", t.pdfMySheet)),
    el("div", { className: "cash-main" },
      panel(t.myRequests, mine.length
        ? table([t.colDate, t.colLabel, t.colAmount, t.colState], mine.map(requestRow), "requests")
        : el("p", { textContent: t.noRequest }))),
    el("p", { className: "cash-saying", textContent: t.choirSaying })));
}

function changeMonthly(current) {
  tab("cash");
  show(
    form(t.myMonthly, [field("amount", { type: "number", min: 100, value: current, required: true })], t.save, async (values) => {
      const result = await api("me/dues", values);
      if (!result.ok) return result;
      showDues();
    }),
    el("p", { textContent: t.fromNextMonth }),
    button(t.back, showDues, "link"),
  );
}

function requestRow(request) {
  const reason = request.status === "rejected" && request.reject_reason ? ` \u00B7 ${request.reject_reason}` : "";
  const cancelNow = button(t.cancel, async () => { if ((await api(`cash/requests/${request.id}/cancel`, {})).ok) showDues(); }, "link");
  return el("tr", {},
    el("td", { className: "date", textContent: shortDay(request.paid_on) }),
    el("td", { className: "what" }, el("span", { textContent: `${request.treasurer}${reason}` })),
    el("td", { className: "amount", textContent: money(request.amount) }),
    el("td", { className: "state" }, el("span", { className: `badge-${request.status}`, textContent: t[`status_${request.status}`] }),
      ...(request.status === "pending" ? [cancelNow] : [])));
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
