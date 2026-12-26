import t from "../core/i18n.js";

// 24px outline icons; every tab also carries its word.
const ICONS = {
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
  songs: "M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0",
  attendance: "M5 4h14v16H5zM8.5 12l2.5 2.5 4.5-5",
  members: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M3 20c0-6 12-6 12 0M17 11a3 3 0 0 0 0-6M18 14c2 1 3 3 3 6",
  cash: "M3 6h18v12H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6",
  me: "M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21c0-8 16-8 16 0",
};

function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", ICONS[name]);
  svg.append(path);
  return svg;
}

/** Draw the bottom bar; `tabs` maps a tab name to the screen it opens. No name hides it. */
export function setTab(active, tabs = {}) {
  const nav = document.querySelector("#tabs");
  document.body.dataset.tab = active ?? "";
  document.body.classList.remove("welcome");
  document.body.classList.toggle("signed", Boolean(active));
  nav.hidden = !active;
  document.querySelector("#appbar").hidden = !active;
  nav.replaceChildren(...Object.entries(tabs).map(([name, open]) => {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.onclick = open;
    if (name === active) tab.setAttribute("aria-current", "page");
    tab.append(icon(name), t[`tab_${name}`]);
    return tab;
  }));
}
