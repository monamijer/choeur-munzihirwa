import { api } from "../core/api.js";
import t, { language } from "../core/i18n.js";
import { showCash } from "./cash.js";
import { downloadButton } from "./reports.js";
import { button, el, errorText, show, tab } from "./auth.js";

const PERIODS = ["month", "year", "all"];

function isoDay(date) {
  return date.toLocaleDateString("sv");
}

function bounds(period) {
  const today = new Date();
  const starts = {
    month: new Date(today.getFullYear(), today.getMonth(), 1),
    year: new Date(today.getFullYear(), 0, 1),
    all: new Date(2000, 0, 1),
  };
  return { from: isoDay(starts[period]), to: isoDay(today) };
}

function money(value) {
  return `${value.toLocaleString(language)} FC`;
}

function day(iso) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString(language);
}

// The preview shows what the file will contain, drawn as a sheet of paper.
function paper(report) {
  const totals = [
    ["opening", report.opening],
    ["income", report.income],
    ["spent", report.spent],
    ["closing", report.closing],
  ];
  const lines = report.entries.map((entry) => {
    const sign = entry.direction === "out" ? "−" : "+";
    return el(
      "li",
      {},
      el(
        "span",
        {},
        el("strong", { textContent: entry.label || t[`category_${entry.category}`] }),
        el("small", { textContent: day(entry.occurred_on) }),
      ),
      el("b", { textContent: `${sign} ${money(entry.amount)}` }),
    );
  });
  return el(
    "article",
    { className: "paper" },
    el("h3", { textContent: t.cashReport }),
    el("small", { textContent: `${day(report.from)} – ${day(report.to)}` }),
    el(
      "dl",
      {},
      ...totals.flatMap(([name, value]) => [
        el("dt", { textContent: t[`report_${name}`] }),
        el("dd", { textContent: money(value) }),
      ]),
    ),
    lines.length ? el("ul", {}, ...lines) : el("p", { textContent: t.noEntry }),
  );
}

export async function showCashReport(period = "month") {
  tab("cash");
  const { from, to } = bounds(period);
  const query = `from=${from}&to=${to}`;
  const response = await api(`reports/cash?${query}`);
  const back = button(t.back, showCash, "link");
  if (!response.ok) {
    show(el("p", { className: "error", textContent: errorText(response) }), back);
    return;
  }
  const periods = el(
    "div",
    { className: "segments periods", role: "radiogroup", ariaLabel: t.period },
    ...PERIODS.map((name) => {
      const radio = el("input", { type: "radio", name: "period", checked: name === period });
      radio.onchange = () => showCashReport(name);
      return el("label", {}, radio, el("span", { textContent: t[`period_${name}`] }));
    }),
  );
  const pdfButton = downloadButton(`reports/cash.pdf?${query}`, `caisse-du-${from}-au`, t.downloadPdf);
  pdfButton.className = ""; // The main action of this screen, not a link to another page.
  show(
    el("h2", { textContent: t.reports }),
    periods,
    paper(response.data),
    pdfButton,
    downloadButton("reports/cash.xlsx", "caisse-complet", t.downloadExcelAll),
    back,
  );
  scrollTo(0, 0);
}
