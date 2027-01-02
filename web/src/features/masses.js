import { api, session } from "../core/api.js";
import t, { language } from "../core/i18n.js";
import { groupByYear } from "../core/timeline.js";
import { pageHero } from "../ui/pageHero.js";
import { button, el, errorText, field, form, show, tab } from "./auth.js";

const MASSES = [1, 2, 3];
const massName = (number) => t[`mass_${number}`];

function longDate(iso) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString(language, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

// The last Sunday that has come, today included: what the administrator most often records
function lastSunday() {
  const day = new Date();
  day.setDate(day.getDate() - day.getDay());
  return day.toLocaleDateString("sv");
}

function massCard(item, canWrite, goBack) {
  const card = el("div", { className: "moment" }, el("strong", { textContent: longDate(item.date) }), el("small", { textContent: massName(item.mass) }));
  if (canWrite) {
    // Two taps: removing a line must never happen by accident
    const remove = button(t.remove, async () => {
      if (remove.textContent !== t.confirmRemove) {
        remove.textContent = t.confirmRemove;
        return;
      }
      if ((await api(`masses/${item.id}`, {}, "DELETE")).ok) {
        showMasses(goBack);
      }
    }, "link");
    card.append(el("div", { className: "moment-actions" }, remove));
  }
  return el("li", {}, card);
}

export async function showMasses(goBack) {
  tab("attendance");
  const response = await api("masses");
  const back = button(t.back, goBack, "link");
  if (!response.ok) {
    show(el("p", { className: "error", textContent: errorText(response) }), back);
    return;
  }
  const canWrite = session.get().user.permissions.includes("mass.write");
  const years = groupByYear(response.data).flatMap(({ year, groups }) => [
    el("h3", { className: "timeline-year", textContent: year }),
    el("ul", { className: "timeline" }, ...groups.map((item) => massCard(item, canWrite, goBack))),
  ]);
  show(
    el("div", { className: "screen" },
      pageHero("note", t.sungMasses, t.massesMotto),
      ...(canWrite ? [button(t.recordMass, () => showRecordMass(goBack))] : []),
      ...(years.length ? years : [el("p", { textContent: t.noMass })]),
      back),
  );
  scrollTo(0, 0);
}

function showRecordMass(goBack) {
  const select = el("select", { name: "mass", ariaLabel: t.whichMass }, ...MASSES.map((number) => el("option", { value: number, textContent: massName(number) })));
  const fields = [
    field("massDate", { name: "date", type: "date", value: lastSunday(), max: new Date().toLocaleDateString("sv"), required: true }),
    el("label", {}, t.whichMass, select),
  ];
  show(
    form(t.recordMass, fields, t.save, async ({ date, mass }) => {
      const result = await api("masses", { date, mass: Number(mass) });
      if (!result.ok) {
        return result;
      }
      showMasses(goBack);
    }),
    button(t.back, () => showMasses(goBack), "link"),
  );
}
