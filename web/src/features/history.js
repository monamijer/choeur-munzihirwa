import { api, session } from "../core/api.js";
import t, { language } from "../core/i18n.js";
import { groupByYear, newestFirst, termLength } from "../core/timeline.js";
import { pageHero } from "../ui/pageHero.js";
import { story, storyList } from "./memory.js";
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

const SHOWN_NAMES = 3;

function namesLine(names) {
  const shown = names.slice(0, SHOWN_NAMES).join(", ");
  const rest = names.length - SHOWN_NAMES;
  return rest > 0 ? `${shown} ${t.andOthers.replace("{n}", rest)}` : shown;
}

function ceremony(group, canEdit) {
  const card = el(
    "div",
    { className: "moment" },
    el(
      "div",
      { className: "moment-head" },
      el("strong", { textContent: longDate(group.date) }),
      el("span", { className: "count-badge", textContent: group.count === 1 ? t.albCountOne : t.albCount.replace("{n}", group.count) }),
    ),
  );
  if (group.names.length) card.append(el("small", { textContent: namesLine(group.names) }));
  if (canEdit) card.append(el("div", { className: "moment-actions" }, button(t.edit, () => showCeremonyDetail(group.date), "link")));
  return el("li", {}, card);
}

function lengthText(item) {
  const { years, months } = termLength(item.started_on, item.ended_on);
  const parts = [];
  if (years > 0) parts.push(years === 1 ? t.yearOne : t.yearMany.replace("{n}", years));
  if (months > 0) parts.push(months === 1 ? t.monthOne : t.monthMany.replace("{n}", months));
  return parts.length ? parts.join(" ") : t.lessThanMonth;
}

function term(item, canWrite) {
  const running = !item.ended_on;
  const card = el(
    "div",
    { className: running ? "moment current" : "moment" },
    running ? el("small", { className: "moment-tag", textContent: t.currentPresident }) : "",
    el("strong", { textContent: item.name }),
    el("small", { textContent: period(item) }),
    el("small", { textContent: lengthText(item) }),
  );
  if (canWrite) {
    const actions = el("div", { className: "moment-actions" }, button(t.edit, () => showEditTerm(item), "link"));
    if (running) actions.append(button(t.endTerm, () => showEndTerm(item), "link"));
    card.append(actions);
  }
  return el("li", {}, card);
}

// The first tap arms the button and the second one confirms, so nothing is removed by accident
function confirmedButton(label, sureLabel, action) {
  const node = button(label, () => {
    if (node.dataset.armed) {
      action();
      return;
    }
    node.dataset.armed = "yes";
    node.textContent = sureLabel;
    setTimeout(() => {
      delete node.dataset.armed;
      node.textContent = label;
    }, 4000);
  }, "link");
  return node;
}

const VIEWS = ["story", "ceremonies", "presidents"];
let currentView = "story";

function switcher(active, onChange) {
  const labels = { story: t.ourStory, ceremonies: t.albCeremonies, presidents: t.presidents };
  return el(
    "div",
    { className: "tabs-row three" },
    ...VIEWS.map((name) => {
      const item = button(labels[name], () => onChange(name));
      item.setAttribute("aria-pressed", String(name === active));
      return item;
    }),
  );
}

function ceremoniesPanel(groups, canEdit) {
  if (groups.length === 0) return [el("p", { textContent: t.noAlb })];
  return groupByYear(groups).flatMap(({ year, groups: items }) => [
    el("h3", { className: "timeline-year", textContent: year }),
    el("ul", { className: "timeline" }, ...items.map((group) => ceremony(group, canEdit))),
  ]);
}

function presidentsPanel(terms, canWrite) {
  if (terms.length === 0) return [el("p", { textContent: t.noPresidents })];
  return [el("ul", { className: "timeline" }, ...newestFirst(terms).map((item) => term(item, canWrite)))];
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
  const { permissions } = session.get().user;
  const canWrite = permissions.includes("presidents.write");
  const canEditCeremonies = permissions.includes("alb.write");

  function panel() {
    if (currentView === "ceremonies") {
      return [...ceremoniesPanel(alb.data, canEditCeremonies), ...(canEditCeremonies ? [button(t.recordCeremony, showCeremony)] : [])];
    }
    if (currentView === "presidents") {
      return [...presidentsPanel(presidents.data, canWrite), ...(canWrite ? [button(t.addTerm, showAddTerm)] : [])];
    }
    return [stories.data.length ? storyList(stories.data, (item) => story(item)) : el("p", { textContent: t.noStory })];
  }

  function draw() {
    show(
      pageHero("people", t.choirHistory, t.historyMotto),
      switcher(currentView, (name) => {
        currentView = name;
        draw();
      }),
      el("div", { className: "history-panel" }, ...panel()),
      back(),
    );
  }

  draw();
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

function showEditTerm(item) {
  const today = new Date().toLocaleDateString("sv");
  show(
    form(
      t.editTerm,
      [
        field("presidentName", { name: "name", maxLength: 80, required: true, value: item.name }),
        field("startedOn", { name: "started_on", type: "date", required: true, max: today, value: item.started_on }),
        field("endedOn", { name: "ended_on", type: "date", value: item.ended_on ?? "" }),
      ],
      t.save,
      async (values) => {
        const result = await api(`presidents/${item.id}`, { ...values, ended_on: values.ended_on || null }, "PATCH");
        if (!result.ok) {
          return result;
        }
        showHistory();
      },
    ),
    button(t.back, showHistory, "link"),
  );
}

// One date, many members: the administrator or the president records a whole ceremony at once
async function showCeremony() {
  const response = await api("members");
  if (!response.ok) {
    show(el("p", { className: "error", textContent: errorText(response) }), button(t.back, showHistory, "link"));
    return;
  }
  const candidates = response.data.filter((member) => !member.alb_date);
  const today = new Date().toLocaleDateString("sv");
  const list = el("ul", { className: "cards" });
  const count = el("p", { role: "status" });
  const detail = el("p", { className: "error", role: "alert" });
  const boxes = candidates.map((member) => {
    const box = el("input", { type: "checkbox", value: member.id, onchange: updateCount });
    const row = el("li", {}, el("label", { className: "check" }, box, member.full_name));
    return { box, row, name: member.full_name.toLowerCase() };
  });

  function updateCount() {
    count.textContent = t.chosenCount.replace("{n}", boxes.filter(({ box }) => box.checked).length);
  }

  function render(query) {
    const shown = boxes.filter(({ name }) => name.includes(query.toLowerCase()));
    list.replaceChildren(...shown.map(({ row }) => row));
    return shown;
  }

  const search = el("input", { type: "search", placeholder: t.search, ariaLabel: t.search });
  search.oninput = () => render(search.value);
  render("");
  updateCount();
  show(
    form(
      t.recordCeremony,
      [
        field("ceremonyDate", { name: "date", type: "date", required: true, max: today }),
        search,
        button(t.selectAll, () => {
          for (const { box } of render(search.value)) {
            box.checked = true;
          }
          updateCount();
        }, "link"),
        candidates.length ? list : el("p", { textContent: t.noCandidates }),
        count,
        detail,
      ],
      t.save,
      async (values) => {
        detail.textContent = "";
        const members = boxes.filter(({ box }) => box.checked).map(({ box }) => box.value);
        const result = await api("alb", { date: values.date, members }, "POST");
        if (!result.ok) {
          detail.textContent = (result.data?.names ?? []).join(", ");
          return result;
        }
        showHistory();
      },
    ),
    button(t.back, showHistory, "link"),
  );
}

// A ceremony can be corrected: move its date, or take one member out of it
async function showCeremonyDetail(date) {
  tab("me");
  const response = await api(`alb/${date}`);
  if (!response.ok) {
    show(el("p", { className: "error", textContent: errorText(response) }), button(t.back, showHistory, "link"));
    return;
  }
  const today = new Date().toLocaleDateString("sv");
  const detail = el("p", { className: "error", role: "alert" });
  const members = response.data.members.map((member) =>
    el(
      "li",
      {},
      el("span", { textContent: member.full_name }),
      confirmedButton(t.removeFromCeremony, t.sureRemove, async () => {
        const result = await api(`alb/${date}/members/${member.id}`, undefined, "DELETE");
        if (result.ok) {
          const left = await api(`alb/${date}`, undefined, "GET", { quiet: true });
          if (left.ok) showCeremonyDetail(date);
          else showHistory();
        } else {
          detail.textContent = errorText(result);
        }
      }),
    ),
  );
  show(
    form(
      longDate(date),
      [
        field("newDate", { name: "date", type: "date", required: true, max: today, value: date }),
        detail,
      ],
      t.changeDate,
      async (values) => {
        detail.textContent = "";
        const result = await api(`alb/${date}`, { date: values.date }, "PATCH");
        if (!result.ok) {
          detail.textContent = (result.data?.names ?? []).join(", ");
          return result;
        }
        showHistory();
      },
    ),
    el("ul", { className: "cards" }, ...members),
    button(t.back, showHistory, "link"),
  );
}
