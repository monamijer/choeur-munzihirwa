import { pageHero } from "../ui/pageHero.js";
import { api, download } from "../core/api.js";
import { isSameChoice, periodChoices, periodQuery } from "../core/period.js";
import t, { language } from "../core/i18n.js";
import { showAttendance, sync } from "./attendance.js";
import { button, el, errorText, show, tab } from "./auth.js";

// A second download of the same file name is asked for explicitly.
export function downloadButton(path, name, label = t.downloadExcel) {
  const extension = path.split("?")[0].endsWith(".pdf") ? "pdf" : "xlsx";
  let confirmed = false;
  const trigger = button(
    label,
    async () => {
      const filename = `${name}-${new Date().toLocaleDateString("sv")}.${extension}`;
      const memory = `downloaded:${filename}`;
      if (localStorage.getItem(memory) && !confirmed) {
        confirmed = true;
        trigger.textContent = t.downloadAgain;
        return;
      }
      trigger.disabled = true;
      const separator = path.includes("?") ? "&" : "?";
      const result = await download(extension === "pdf" ? `${path}${separator}lang=${language}` : path);
      trigger.disabled = false;
      confirmed = false;
      if (!result.ok) {
        trigger.textContent = errorText(result);
        return;
      }
      const url = URL.createObjectURL(result.blob);
      el("a", { href: url, download: filename }).click();
      URL.revokeObjectURL(url);
      localStorage.setItem(memory, "1");
      trigger.textContent = label;
    },
    "row",
  );
  return trigger;
}

// The year of the first open is not known yet, the server answers with the current one
const DEFAULT_CHOICE = { period: "year", year: null };

export async function showPresenceList() {
  tab("attendance");
  await sync(); // Send what is waiting on this phone before counting.
  return renderPresenceList(DEFAULT_CHOICE);
}

function choiceLabel({ period, year }, currentYear) {
  if (period === "month") return t.period_month;
  return year === currentYear ? t.period_year : String(year);
}

async function renderPresenceList(choice) {
  const query = choice.year === null ? "period=year" : periodQuery(choice);
  const response = await api(`reports/attendance?${query}`);
  const back = button(t.back, showAttendance, "link");
  if (!response.ok) return show(el("p", { className: "error", textContent: errorText(response) }), back);
  const { rehearsals, members, years, year } = response.data;
  const active = choice.year === null ? { period: "year", year } : choice;
  const switcher = el(
    "div",
    { className: "tabs-row fit", role: "group", ariaLabel: t.period },
    ...periodChoices(years).map((option) => {
      const item = button(choiceLabel(option, year), () => renderPresenceList(option));
      item.setAttribute("aria-pressed", String(isSameChoice(option, active)));
      return item;
    }),
  );
  const range = [response.data.from, response.data.to]
    .map((day) => new Date(`${day}T12:00:00`).toLocaleDateString(language))
    .join(" – ");
  const STATES = ["present", "late", "absent", "excused"];
  const sum = (state) => el("div", { className: `count ${state}` },
    el("strong", { textContent: String(members.reduce((total, m) => total + m[state], 0)) }),
    el("small", { textContent: t[`mark_${state}`] }));
  const search = el("input", { type: "search", placeholder: t.search, ariaLabel: t.search });
  search.oninput = () => {
    const query = search.value.toLocaleLowerCase();
    for (const row of document.querySelectorAll(".list-table tbody tr")) {
      row.hidden = !row.firstChild.textContent.toLocaleLowerCase().includes(query);
    }
  };
  show(el("div", { className: "screen" },
    pageHero("people", t.presenceList, t.presenceMotto),
    switcher,
    el("small", { className: "period-range", textContent: `${range} · ${rehearsals} ${t.rehearsalsInPeriod}` }),
    el("div", { className: "counts" }, sum("present"), sum("absent"), sum("late")),
    search,
    el(
      "table",
      { className: "list-table" },
      el(
        "thead",
        {},
        el(
          "tr",
          {},
          el("th", { scope: "col", textContent: t.full_name }),
          ...STATES.map((state) =>
            el("th", { scope: "col", className: state }, el("abbr", { title: t[`mark_${state}`], textContent: t[`markShort_${state}`] })),
          ),
          el("th", { scope: "col", textContent: "%" }),
        ),
      ),
      el(
        "tbody",
        {},
        ...members.map((m) =>
          el(
            "tr",
            {},
            el("th", { scope: "row", textContent: m.full_name }),
            ...STATES.map((state) => el("td", { textContent: m[state] })),
            el("td", { className: "rate", textContent: m.rate === null ? "—" : `${m.rate} %` }),
          ),
        ),
      ),
    ),
    back,
  ));
}
