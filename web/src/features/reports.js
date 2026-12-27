import { api, download } from "../core/api.js";
import t, { language } from "../core/i18n.js";
import { showAttendance, sync } from "./attendance.js";
import { avatar, button, el, errorText, show, tab } from "./auth.js";

export function downloadButton(path, name, label = t.downloadExcel) {
  const extension = path.split("?")[0].endsWith(".pdf") ? "pdf" : "xlsx";
  const trigger = button(label, async () => {
    trigger.disabled = true;
    const result = await download(extension === "pdf" ? `${path}?lang=${language}` : path);
    trigger.disabled = false;
    if (!result.ok) return void (trigger.textContent = errorText(result));
    const url = URL.createObjectURL(result.blob);
    el("a", { href: url, download: `${name}-${new Date().toLocaleDateString("sv")}.${extension}` }).click();
    URL.revokeObjectURL(url);
  }, "row");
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
    el("ul", {}, ...members.map((m) => el("li", {}, avatar(m.full_name),
      el("span", {}, el("strong", { textContent: m.full_name }),
        el("small", { textContent: `${t.mark_present} ${m.present} · ${t.mark_late} ${m.late} · ${t.mark_absent} ${m.absent} · ${t.mark_excused} ${m.excused}` })),
      el("strong", { textContent: m.rate === null ? "—" : `${m.rate} %` })))),
    back,
  );
}
