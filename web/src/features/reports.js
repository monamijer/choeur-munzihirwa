import { pageHero } from "../ui/pageHero.js";
import { besidePhotos } from "./memory.js";
import { api, download } from "../core/api.js";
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

export async function showPresenceList() {
  tab("attendance");
  await sync(); // Send what is waiting on this phone before counting.
  const response = await api("reports/attendance");
  const back = button(t.back, showAttendance, "link");
  if (!response.ok) return show(el("p", { className: "error", textContent: errorText(response) }), back);
  const { rehearsals, members } = response.data;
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
    besidePhotos(pageHero("people", t.presenceList, t.presenceMotto)),
    el("small", { textContent: `${rehearsals} ${t.rehearsalsInYear}` }),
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
