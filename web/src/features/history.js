import { api, session } from "../core/api.js";
import t, { language } from "../core/i18n.js";
import { story } from "./memory.js";
import { button, el, errorText, field, form, show, showMe, tab } from "./auth.js";

function longDate(iso) {
  return new Date(`${iso}T12:00:00`).toLocaleDateString(language, { dateStyle: "long" });
}

function period(term) {
  return `${longDate(term.started_on)} – ${term.ended_on ? longDate(term.ended_on) : t.presentDay}`;
}

function back() {
  return button(t.back, showMe, "link");
}

function ceremony(group) {
  const count = group.count === 1 ? t.albCountOne : t.albCount.replace("{n}", group.count);
  return el(
    "li",
    {},
    el(
      "span",
      {},
      el("strong", { textContent: longDate(group.date) }),
      el("small", { textContent: group.names.length ? `${count} · ${group.names.join(", ")}` : count }),
    ),
  );
}

function term(item, canWrite) {
  const row = el(
    "li",
    {},
    el("span", {}, el("strong", { textContent: item.name }), el("small", { textContent: period(item) })),
  );
  if (canWrite && !item.ended_on) {
    row.append(button(t.endTerm, () => showEndTerm(item), "link"));
  }
  return row;
}

// Everyone reads the history; only the administrator edits the list of presidents
export async function showHistory() {
  tab("me");
  const [alb, presidents, stories] = await Promise.all([api("alb"), api("presidents"), api("history")]);
  const failed = [alb, presidents, stories].find((response) => !response.ok);
  if (failed) {
    show(el("p", { className: "error", textContent: errorText(failed) }), back());
    return;
  }
  const canWrite = session.get().user.permissions.includes("presidents.write");
  show(
    el(
      "div",
      { className: "split-page" },
      el("header", { className: "page-banner me" }, el("h2", { textContent: t.choirHistory })),
      el(
        "div",
        { className: "page-main" },
        el("h3", { textContent: t.ourStory }),
        stories.data.length
          ? el("div", { className: "stories" }, ...stories.data.map((item) => story(item)))
          : el("p", { textContent: t.noStory }),
        el("h3", { textContent: t.albCeremonies }),
        alb.data.length
          ? el("ul", { className: "cards" }, ...alb.data.map(ceremony))
          : el("p", { textContent: t.noAlb }),
        el("h3", { textContent: t.presidents }),
        presidents.data.length
          ? el("ul", { className: "cards" }, ...presidents.data.map((item) => term(item, canWrite)))
          : el("p", { textContent: t.noPresidents }),
        ...(canWrite ? [button(t.addTerm, showAddTerm)] : []),
      ),
      back(),
    ),
  );
  scrollTo(0, 0);
}

function showAddTerm() {
  const today = new Date().toLocaleDateString("sv");
  show(
    form(
      t.addTerm,
      [
        field("presidentName", { name: "name", maxLength: 80, required: true }),
        field("startedOn", { name: "started_on", type: "date", required: true, max: today }),
        field("endedOn", { name: "ended_on", type: "date", max: today }),
      ],
      t.save,
      async (values) => {
        const result = await api("presidents", { ...values, ended_on: values.ended_on || null }, "POST");
        if (!result.ok) {
          return result;
        }
        showHistory();
      },
    ),
    button(t.back, showHistory, "link"),
  );
}

function showEndTerm(item) {
  const today = new Date().toLocaleDateString("sv");
  show(
    form(
      `${t.endTerm} : ${item.name}`,
      [field("endTermOn", { name: "ended_on", type: "date", required: true, min: item.started_on, max: today })],
      t.save,
      async (values) => {
        const result = await api(`presidents/${item.id}/end`, { ended_on: values.ended_on }, "POST");
        if (!result.ok) {
          return result;
        }
        showHistory();
      },
    ),
    button(t.back, showHistory, "link"),
  );
}
