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

function ceremony(group, canEdit) {
  const count = group.count === 1 ? t.albCountOne : t.albCount.replace("{n}", group.count);
  const row = el(
    "li",
    {},
    el(
      "span",
      {},
      el("strong", { textContent: longDate(group.date) }),
      el("small", { textContent: group.names.length ? `${count} · ${group.names.join(", ")}` : count }),
    ),
  );
  if (canEdit) {
    row.append(button(t.edit, () => showCeremonyDetail(group.date), "link"));
  }
  return row;
}

function term(item, canWrite) {
  const row = el(
    "li",
    {},
    el("span", {}, el("strong", { textContent: item.name }), el("small", { textContent: period(item) })),
  );
  if (canWrite) {
    row.append(button(t.edit, () => showEditTerm(item), "link"));
    if (!item.ended_on) {
      row.append(button(t.endTerm, () => showEndTerm(item), "link"));
    }
  }
  return row;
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
          ? el("ul", { className: "cards" }, ...alb.data.map((group) => ceremony(group, canEditCeremonies)))
          : el("p", { textContent: t.noAlb }),
        el("h3", { textContent: t.presidents }),
        presidents.data.length
          ? el("ul", { className: "cards" }, ...presidents.data.map((item) => term(item, canWrite)))
          : el("p", { textContent: t.noPresidents }),
        ...(canEditCeremonies ? [button(t.recordCeremony, showCeremony)] : []),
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
