import { api } from "../core/api.js";
import t, { language } from "../core/i18n.js";
import { button, el, errorText, field, form, show, tab } from "./auth.js";

// 1 January 2024 was a Monday, which gives each day its name in the chosen language.
function dayName(index) {
  return new Date(2024, 0, 1 + index).toLocaleDateString(language, { weekday: "long" });
}

export async function showSchedule(goBack) {
  tab("me");
  const response = await api("schedule");
  const back = button(t.back, goBack, "link");
  if (!response.ok) {
    show(el("p", { className: "error", textContent: errorText(response) }), back);
    return;
  }
  const { weekdays, starts, hours, place, reminder_minutes: reminder, min_rolls: minRolls, require_dues: requireDues, next } = response.data;
  const boxes = [0, 1, 2, 3, 4, 5, 6].map((index) =>
    el("input", { type: "checkbox", value: index, checked: weekdays.includes(index) }));
  const dues = el("input", { type: "checkbox", checked: requireDues });
  const fields = [
    // The days sit side by side and wrap, to save height.
    el("div", { className: "days", role: "group", ariaLabel: t.choirSettings },
      ...boxes.map((box, index) => el("label", {}, box, el("span", { textContent: dayName(index) })))),
    field("startTime", { name: "starts", type: "time", value: starts, required: true }),
    field("hours", { type: "number", min: 1, max: 8, value: hours, required: true }),
    field("place", { maxLength: 80, value: place }),
    field("reminderMinutes", { name: "reminder_minutes", type: "number", min: 5, max: 240, value: reminder, required: true }),
    field("minRolls", { name: "min_rolls", type: "number", min: 1, max: 7, value: minRolls, required: true }),
    el("label", { className: "check" }, dues, t.requireDues),
  ];
  const options = { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" };
  show(
    form(t.choirSettings, fields, t.save, async (values) => {
      const chosen = boxes.filter((box) => box.checked).map((box) => Number(box.value));
      const result = await api("schedule", { ...values, weekdays: chosen, require_dues: dues.checked });
      if (!result.ok) {
        return result;
      }
      showSchedule(goBack);
    }),
    ...(next.length ? [el("h3", { textContent: t.nextDates })] : []),
    el("ul", { className: "cards" }, ...next.map((date) =>
      el("li", {}, new Date(date).toLocaleString(language, options)))),
    back,
  );
}
