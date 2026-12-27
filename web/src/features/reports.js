import { api, download } from "../core/api.js";
import t, { language } from "../core/i18n.js";
import { showAttendance, sync } from "./attendance.js";
import { avatar, button, el, errorText, show, tab } from "./auth.js";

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
  show(
    el("h2", { textContent: t.presenceList }),
    el("small", { textContent: `${rehearsals} ${t.rehearsalsInYear}` }),
    ...(rehearsals ? [downloadButton("reports/attendance.xlsx", "presences")] : []),
    el(
      "ul",
      {},
      ...members.map((m) =>
        el(
          "li",
          {},
          avatar(m.full_name),
          el(
            "span",
            {},
            el("strong", { textContent: m.full_name }),
            el("small", {
              textContent: `${t.mark_present} ${m.present} · ${t.mark_late} ${m.late} · ${t.mark_absent} ${m.absent} · ${t.mark_excused} ${m.excused}`,
            }),
          ),
          el("strong", { textContent: m.rate === null ? "—" : `${m.rate} %` }),
        ),
      ),
    ),
    back,
  );
}
